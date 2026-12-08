#!/usr/bin/env python3
"""Serve the game locally and open it in the default browser.

Zero third-party dependencies. Uses only the Python standard library.
    python3 run.py [port]
"""
import os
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


def main():
    root = os.path.dirname(os.path.abspath(__file__))
    os.chdir(root)
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8000
    try:
        httpd = ThreadingHTTPServer(("127.0.0.1", port), Handler)
    except OSError:
        # Port busy: try a few nearby ones.
        for p in range(port + 1, port + 20):
            try:
                httpd = ThreadingHTTPServer(("127.0.0.1", p), Handler)
                port = p
                break
            except OSError:
                continue
        else:
            print(f"Could not bind a port near {port}.")
            return 1

    url = f"http://127.0.0.1:{port}/"
    print(f"\n  Descent is running at {url}")
    print("  Press Ctrl+C to stop.\n")
    threading.Timer(0.5, lambda: webbrowser.open(url)).start()
    try:
        httpd.serve_forever()
    except KeyboardInterrupt:
        print("\n  Stopped.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
