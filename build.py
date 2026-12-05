#!/usr/bin/env python3
"""Build the GitHub Pages files from app.html (the single-file source, also used for the preview).
Writes index.html (strict Content Security Policy), app.css, app.js. Usage: python3 build.py [peer-host for tests]"""
import re, sys, os
here = os.path.dirname(os.path.abspath(__file__))
src = open(os.path.join(here, "app.html"), encoding="utf-8").read()
css = re.search(r"<style>\n(.*?)</style>", src, re.S).group(1)
js = re.search(r"<script>\n(.*?)</script>", src, re.S).group(1)
body = src[src.index('<div class="wrap">'):src.index('<script src=')]
title = re.search(r"<title>(.*?)</title>", src).group(1)
desc = re.search(r'<meta name="description" content="(.*?)">', src).group(1)
peer = sys.argv[1] if len(sys.argv) > 1 else "0.peerjs.com"
local = peer.startswith(("127.", "localhost"))
connect = f"http://{peer} ws://{peer}" if local else f"https://{peer} wss://{peer}"
csp = ("default-src 'none'; "
       "script-src 'self'; "
       "worker-src 'self'; "
       f"connect-src 'self' {connect}; "
       "style-src 'self'; img-src 'self' blob: data:; manifest-src 'self'; "
       "base-uri 'none'; form-action 'none'; object-src 'none'")
html = f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
<meta http-equiv="Content-Security-Policy" content="{csp}">
<meta name="referrer" content="no-referrer">
<title>{title}</title>
<meta name="description" content="{desc}">
<meta name="theme-color" content="#f6efe2">
<link rel="manifest" href="manifest.webmanifest">
<link rel="icon" href="icon.svg" type="image/svg+xml">
<link rel="apple-touch-icon" href="icon.png">
<link rel="stylesheet" href="app.css">
<script src="vendor/peerjs-1.5.4.min.js" defer></script>
<script src="app.js" defer></script>
</head>
<body>
{body}</body>
</html>
"""
open(os.path.join(here, "index.html"), "w", encoding="utf-8").write(html)
open(os.path.join(here, "app.css"), "w", encoding="utf-8").write(css)
open(os.path.join(here, "app.js"), "w", encoding="utf-8").write(js + "\nif ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(function () {});\n")
print("built index.html, app.css, app.js; CSP connect:", connect)
