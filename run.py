#!/usr/bin/env python3
"""Serve the game locally and open it in the default browser.

Zero third-party dependencies. Uses only the Python standard library.
    python3 run.py [port] [--lan] [--host=ADDR]

--lan binds to 0.0.0.0 so devices on the same network can connect.
"""
import os
import socket
import sys
import threading
import webbrowser
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler


class Handler(SimpleHTTPRequestHandler):
    def end_headers(self):
        # Always serve fresh files while iterating.
        self.send_header("Cache-Control", "no-store, max-age=0")
        super().end_headers()

    def log_message(self, fmt, *args):
        # Quieter console: only log non-200s.
        if args and str(args[1]) != "200":
            super().log_message(fmt, *args)


def lan_ip():
    """Best-effort primary LAN address (no packets are sent)."""
    try:
        s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        s.connect(("8.8.8.8", 80))
        ip = s.getsockname()[0]
        s.close()
        return ip
    except OSError:
        return None


def main():
    root = os.path.dirname(os.path.abspath(__file__))
    os.chdir(root)

    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    flags = [a for a in sys.argv[1:] if a.startswith("--")]
    port = int(args[0]) if args else 8000
    host = "127.0.0.1"
    for flag in flags:
        if flag == "--lan":
            host = "0.0.0.0"
        elif flag.startswith("--host="):
            host = flag.split("=", 1)[1]

    try:
        httpd = ThreadingHTTPServer((host, port), Handler)
    except OSError:
        # Port busy: try a few nearby ones.
        for p in range(port + 1, port + 20):
            try:
                httpd = ThreadingHTTPServer((host, p), Handler)
                port = p
                break
            except OSError:
                continue
        else:
            print(f"Could not bind {host}:{port} or nearby ports.")
            return 1

    local = f"http://127.0.0.1:{port}/"
    print(f"\n  Descent is running at {local}")
    if host == "0.0.0.0":
        ip = lan_ip()
        if ip:
            print(f"  On your phone / LAN: http://{ip}:{port}/")
        else:
            print(f"  On your phone / LAN: http://<this-machine-ip>:{port}/")
    print("  Press Ctrl+C to stop.\n")
    threading.Timer(0.5, lambda: webbrowser.open(local)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n  Stopped.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
