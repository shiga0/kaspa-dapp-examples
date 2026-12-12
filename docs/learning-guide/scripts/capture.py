"""Capture read-only local Devnet screens with an isolated Chrome profile."""
import argparse
import asyncio
import base64
import json
import re
import subprocess
import tempfile
import time
from pathlib import Path
from urllib.request import urlopen

from websockets.asyncio.client import connect

GUIDE = Path(__file__).resolve().parents[1]
SERVER = GUIDE.parents[1] / "examples/01-basics/node-connection/server.mjs"
ORIGIN = "http://127.0.0.1:8787"


def get_json(url):
    with urlopen(url, timeout=10) as response:
        return json.load(response)


async def capture(websocket_url):
    async with connect(websocket_url, max_size=16 * 1024 * 1024) as socket:
        request_id = 0

        async def call(method, **params):
            nonlocal request_id
            request_id += 1
            await socket.send(json.dumps(dict(id=request_id, method=method, params=params)))
            while True:
                message = json.loads(await asyncio.wait_for(socket.recv(), 10))
                if message.get("id") == request_id:
                    if "error" in message:
                        raise RuntimeError(method)
                    return message["result"]

        async def evaluate(expression):
            result = await call("Runtime.evaluate", expression=expression, returnByValue=True)
            return result["result"].get("value")

        async def screenshot(folder, name):
            result = await call("Page.captureScreenshot", format="png")
            folder.mkdir(parents=True, exist_ok=True)
            (folder / name).write_bytes(base64.b64decode(result["data"]))

        await call("Page.enable")
        await call("Emulation.setDeviceMetricsOverride", width=1280, height=900,
                   deviceScaleFactor=1, mobile=False)
        routes = re.findall(r"\['(/[^']*)', \['[^']*\.html', 'text/html'\]\]", SERVER.read_text())
        if not routes:
            raise RuntimeError("No HTML routes found")
        variant_titles = {
            "/advanced-amm": "Advanced Native AMM",
            "/asset-composability": "Asset Composability",
            "/stablecoin-oracle": "Stablecoin Oracle",
        }
        for route in routes:
            await call("Page.navigate", url=ORIGIN + route)
            for _ in range(100):
                page = await evaluate(
                    '[location.origin, location.pathname, document.readyState, '
                    'document.querySelector("h1")?.innerText]')
                if (page and page[:3] == [ORIGIN, route, "complete"] and page[3]
                        and variant_titles.get(route, page[3]) == page[3]):
                    break
                await asyncio.sleep(0.08)
            else:
                raise RuntimeError(f"Page not ready: {route}")

            await asyncio.sleep(0.2)
            folder = GUIDE / "images" / (route.strip("/") or "home")
            await screenshot(folder, "01-initial.png")
            print(route, page[3], flush=True)

            if route in ("/counter", "/voting", "/cryptography"):
                sample = route.strip("/")
                button, output, filename = (
                    ("hash-run", "hash-result", "02-public-hash.png") if sample == "cryptography"
                    else (f"{sample}-compile", f"{sample}-artifact", "02-compile.png")
                )
                if sample == "cryptography":
                    await evaluate('document.getElementById("hash-input").value = "abc"')
                await evaluate(f"document.getElementById({json.dumps(button)}).click()")
                for _ in range(100):
                    if await evaluate(f"document.getElementById({json.dumps(output)}).textContent.trim()"):
                        break
                    await asyncio.sleep(0.1)
                else:
                    raise RuntimeError(f"Read-only result not shown: {route}")
                await evaluate(f"document.getElementById({json.dumps(output)}).scrollIntoView({{block:'center'}})")
                await screenshot(folder, filename)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--chrome", default="/Applications/Google Chrome.app/Contents/MacOS/Google Chrome")
    options = parser.parse_args()
    node = get_json(ORIGIN + "/api/node")
    if node.get("network") != "devnet":
        raise SystemExit(f"Connected Devnet node required at {ORIGIN}")
    with tempfile.TemporaryDirectory(prefix="kaspa-guide-") as profile:
        browser = subprocess.Popen(
            [options.chrome, "--headless", "--disable-background-networking",
             "--disable-sync", "--no-first-run", "--no-default-browser-check",
             "--remote-debugging-port=0", f"--user-data-dir={profile}", "about:blank"],
            stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            port_file = Path(profile) / "DevToolsActivePort"
            for _ in range(100):
                if port_file.exists():
                    break
                time.sleep(0.1)
            else:
                raise RuntimeError("Chrome DevTools port unavailable")
            port = port_file.read_text().splitlines()[0]
            targets = get_json(f"http://127.0.0.1:{port}/json/list")
            page = next(target for target in targets if target["type"] == "page")
            asyncio.run(capture(page["webSocketDebuggerUrl"]))
        finally:
            browser.terminate()
            browser.wait(timeout=15)


if __name__ == "__main__":
    main()
