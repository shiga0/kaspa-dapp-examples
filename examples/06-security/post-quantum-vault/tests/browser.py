import asyncio
import json
import sys
import urllib.request
from pathlib import Path

from websockets.asyncio.client import connect

sys.path.insert(0, str(Path(__file__).resolve().parents[3] / "03-assets" / "shared" / "verification"))
from session import PublicJournal

app = f"http://127.0.0.1:{int(sys.argv[3]) if len(sys.argv) > 3 else 8807}"


async def main():
    journal = PublicJournal(sys.argv[2])
    with urllib.request.urlopen(f"http://127.0.0.1:{int(sys.argv[1])}/json/list", timeout=10) as res:
        target = next(item["webSocketDebuggerUrl"] for item in json.load(res) if item["type"] == "page")
    if not target.startswith("ws://127.0.0.1:"):
        raise RuntimeError("Use a local verification browser.")
    async with connect(target) as ws:
        call_id = 0
        async def call(method, **params):
            nonlocal call_id
            call_id += 1
            await ws.send(json.dumps(dict(id=call_id, method=method, params=params)))
            while True:
                obj = json.loads(await ws.recv())
                if obj.get('id') == call_id:
                    assert 'error' not in obj, obj
                    return obj['result']
        async def js(code):
            r = await call('Runtime.evaluate', expression=code, returnByValue=True)
            return r['result'].get('value')
        async def wait(code):
            for _ in range(120):
                if (value := await js(code)): return value
                await asyncio.sleep(.1)
            raise AssertionError((code, await js('document.body.innerText')))
        async def page(path, condition):
            await call('Page.navigate', url=app+path)
            await wait(condition)
        async def wallet():
            await page('/wallet', 'document.querySelector("#generate")?.disabled === false')
            await js('document.querySelector("#generate").click()')
            return await wait('document.querySelector("#address")?.textContent.startsWith("kaspadev:") && document.querySelector("#address").textContent')
        await page('/post-quantum-vault', 'Boolean(document.querySelector("#pq-algorithm"))')
        await wait('document.querySelector("#pq-wallet")?.textContent.includes("Create a Devnet wallet")')
        await wallet()
        await page('/post-quantum-vault', 'document.querySelector("#pq-generate")?.disabled === false')
        for variant, size in [('ml-dsa-44', 2420), ('slh-dsa-sha2-128s', 7856)]:
            await js(f'const picker{size} = document.querySelector("#pq-algorithm"); '
                     f'picker{size}.value = "{variant}"; picker{size}.dispatchEvent(new Event("change")); '
                     'document.querySelector("#pq-generate").click()')
            await wait('document.querySelector("#pq-sign")?.disabled === false')
            await js('document.querySelector("#pq-sign").click()')
            await wait('document.querySelector("#pq-verify")?.disabled === false')
            await js('document.querySelector("#pq-verify").click()')
            verified = await wait('document.querySelector("#pq-results")?.textContent.includes("Valid signature") && document.querySelector("#pq-results").textContent')
            await js('document.querySelector("#pq-test").click()')
            rejected = await wait('document.querySelector("#pq-results")?.textContent.split("rejected").length === 6 && document.querySelector("#pq-results").textContent')
            await page('/post-quantum-vault', f'document.querySelector("#pq-details")?.textContent.includes("Signature {size} bytes") && document.querySelector("#pq-test")?.disabled === false')
            journal.set(variant, {'verification': verified, 'rejections': rejected})
            print(variant, 'verified, five invalid cases rejected, reload restored session', flush=True)


if __name__ == '__main__':
    asyncio.run(main())
