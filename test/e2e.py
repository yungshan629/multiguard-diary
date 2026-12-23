"""End-to-end check in the real Workers runtime, with a stub in place of Gemini.

Run:  python test/e2e.py      (needs: pip install playwright && playwright install chromium)
Uses a throwaway database in a temp folder; never touches .wrangler or production.
"""
import base64, datetime as dt, json, os, pathlib, subprocess, sys, tempfile, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).parent.parent; OUT = pathlib.Path(os.environ.get("SHOTS", tempfile.mkdtemp())); OUT.mkdir(exist_ok=True, parents=True)
PORT, BASE, PASS = 8791, "http://localhost:8791", "test-passcode-123"
seen, mode = [], {"fail": False, "models": set(), "blood": set(), "new": None, "lab": None, "slow": False, "face": "calm", "vet": 0, "printed": True, "pages": None, "second": None, "order": set()}
VOICE = dict(transcript="今天吃得比較少，早上吐了一次。", appetite="less", activity="not_mentioned", tags=["vomiting", "made_up"])
LAB = {"is_lab_report": True, "report_date": "2026-07-22", "clinic": "Test Vets", "results": [
  dict(code="CREA", name="CREA", qualifier="", value=158, unit="umol/L", ref_low=71, ref_high=212, flag="normal"),
  dict(code="BUN", name="BUN", qualifier="", value=13.9, unit="mmol/L", ref_low=5.7, ref_high=12.9, flag="high"),
  dict(code="K", name="K", qualifier="", value=41, unit="mmol/L", ref_low=3.5, ref_high=5.8, flag="normal"),
  dict(code="OTHER", name="<img src=x onerror=alert(1)>", qualifier="<", value=5, unit="?", ref_low=None, ref_high=None, flag="none")]}
class Stub(BaseHTTPRequestHandler):
    def do_POST(self):
        b = json.loads(self.rfile.read(int(self.headers["content-length"]))); seen.append(b)
        model = self.path.split("/")[-1].split(":")[0]; mode["models"].add(model); q = b["generationConfig"]["responseFormat"]["text"]["schema"]["properties"]
        if "results" in q or "has_interpretation" in q: mode["blood"].add(model)
        if mode["slow"]: time.sleep(4)
        if mode["fail"] == "main" and "3.8" in self.path: self.send_response(503); self.end_headers(); return
        if mode["fail"] is True: self.send_response(503); self.end_headers(); return
        p = b["generationConfig"]["responseFormat"]["text"]["schema"]["properties"]; imgs = [x["inlineData"]["data"] for x in b["contents"][0]["parts"] if "inlineData" in x]
        if "results" in p and mode["pages"]: o = mode["pages"][int(base64.b64decode(imgs[0])[-1:])]
        elif "results" in p: o = mode["lab"] or LAB; o = mode["second"] if mode["second"] and "last row" in b["contents"][0]["parts"][0]["text"] else o
        elif "has_interpretation" in p:
            mode["vet"] += 1; base = dict(has_interpretation=False, author=None, original="", en="", zh="", mentions=[], nothing_else=False, follow_ups=[], remarks="", remarks_zh="")
            if not imgs: o = {**base, "has_interpretation": True, "en": "Kidneys a little worse.", "mentions": [dict(code="CREA", name="creatinine", says="high"), dict(code="BAD", name="x", says="?")]}
            elif mode["printed"]: o = {**base, "has_interpretation": True, "author": "Dr Test", "original": "Urea is mildly increased.", "en": "Urea is a little high.", "zh": "尿素輕微偏高。", "mentions": [dict(code="BUN", name="BUN", says="high")], "follow_ups": [dict(en="Urine specific gravity", zh="尿比重")]}
            else: o = base
        elif "transcript" in p: o = VOICE if "appetite" in p else {"transcript": "醫生說腎指數高一點"}
        elif "pattern" in p: mode["look"] = len(imgs); o = dict(cat_visible=True, breed_en="Domestic shorthair", breed_zh="米克斯（短毛）", pattern="tabby", base="#ab8f6b", mark="#4a3a2b", light="#e8dcc6", eye="#8fb86a", nose="red;}</style>", patch="#4a3a2b", white_chest=False, white_paws=False, long_hair=False, ears="upright")
        elif "muzzle" in p: o = dict(face_visible=mode["face"] != "asleep", image_quality="good", doing="sleeping" if mode["face"] == "asleep" else "awake", ears="1", eyes="1", muzzle="1" if mode["face"] == "sore" else "0", whiskers="0", head="cannot_see", description="眼睛半閉。")
        elif "thinner" in p:
            new = "A" if imgs[0] == mode["new"] else "B"; mode["order"].add(new)
            o = dict(comparable=True, thinner=new, rougher_coat="neither", narrower_eyes="cannot_tell", more_hunched="neither", evidence=f"[{new}] 的腰線比較窄。")
        else: mode["new"] = imgs[0]; o = dict(cat_visible=True, image_quality="good", view="side", posture="loaf", description="一隻虎斑貓趴在墊子上。")
        r = json.dumps({"candidates": [{"content": {"parts": [{"text": json.dumps(o)}]}}]}).encode()
        self.send_response(200); self.send_header("content-length", str(len(r))); self.end_headers(); self.wfile.write(r)
    def log_message(self, *a): pass
threading.Thread(target=HTTPServer(("127.0.0.1", 8792), Stub).serve_forever, daemon=True).start()

tmp = tempfile.mkdtemp(); env = {**os.environ, "WRANGLER_SEND_METRICS": "false", "CI": "1"}
wr = ["npx", "wrangler"]
subprocess.run([*wr, "d1", "migrations", "apply", "DB", "--local", "--persist-to", tmp], cwd=ROOT, env=env, check=True, capture_output=True)
log = open(OUT / "wrangler.log", "w")
srv = subprocess.Popen([*wr, "dev", "--port", str(PORT), "--persist-to", tmp, "--test-scheduled", "--var", f"APP_PASSCODE:{PASS}", "SESSION_SECRET:" + "a" * 40, "GEMINI_API_KEY:stub", "GEMINI_BASE:http://127.0.0.1:8792"], cwd=ROOT, env=env, stdout=log, stderr=log, start_new_session=True)
def ok(c, m): print(("ok   " if c else "FAIL ") + m); ok.bad += not c
ok.bad = 0
try:
    for _ in range(60):
        try: urllib.request.urlopen(BASE + "/api/demo").read(); break
        except Exception: time.sleep(1)
    with sync_playwright() as p:
        br = p.chromium.launch(args=["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"]); ctx = br.new_context(viewport={"width": 390, "height": 844}, device_scale_factor=2, locale="zh-TW", permissions=["microphone"]); pg = ctx.new_page(); errs = []
        pg.on("pageerror", lambda e: errs.append(str(e))); pg.on("console", lambda m: m.type == "error" and "status of 401" not in m.text and errs.append(m.text)); pg.on("dialog", lambda d: (errs.append("dialog"), d.dismiss()))
        shot = lambda n, full=True: pg.screenshot(path=str(OUT / f"{n}.png"), full_page=full)
        wide = lambda: pg.evaluate("document.documentElement.scrollWidth - innerWidth")
        # public demo
        pg.goto(BASE + "/"); pg.wait_for_selector("figure svg"); ok("drifting down" in pg.inner_text("main"), "demo shows the detected decline"); shot("demo-trends"); ok(wide() <= 0, "demo fits a phone")
        pg.click("nav button:nth-child(2)"); pg.wait_for_selector(".multiples svg"); ok("outside the range" in pg.inner_text("main") and "Potassium 3.4 ▼: not mentioned" in pg.inner_text("main"), "demo: vet comments first, gap raised"); shot("demo-labs"); ok(wide() <= 0, "labs fit a phone")
        pg.click("nav button:nth-child(3)"); pg.wait_for_selector(".wall img"); pg.wait_for_selector("img.collage"); pg.wait_for_selector(".mascot svg"); ok(pg.locator(".strip .reel").first.locator("button").count() == 13, "demo: photo strip"); shot("demo-album"); ok(wide() <= 0, "photo wall fits a phone"); pg.click("nav button:nth-child(4)"); shot("demo-method")
        # private side is closed
        api = lambda m, u, **k: ctx.request.fetch(BASE + u, method=m, headers={"origin": BASE, **k.pop("headers", {})}, **k)
        for m, u in [("GET", "/api/state"), ("GET", "/api/export"), ("PUT", "/api/logs/2026-01-01"), ("GET", "/api/files/report/x"), ("POST", "/api/reports")]: ok(api(m, u).status == 401, f"signed out: {m} {u} refused")
        pg.goto(BASE + "/app"); pg.fill("#pc", "wrong"); pg.click("form .btn"); pg.locator("#toast:not(:empty)").wait_for(); ok("不正確" in pg.inner_text("#toast"), "wrong passcode refused")
        pg.fill("#pc", PASS); pg.click("form .btn"); pg.wait_for_selector(".capture"); ok("第 1 天" in pg.inner_text("main"), "sign in, first weigh-in requested"); shot("app-empty")
        ok(ctx.request.fetch(BASE + "/api/settings", method="PUT", headers={"origin": "https://evil.example"}, data={"cat_name": "x"}).status == 403, "cross-site write refused")
        # a recording is kept first, then written into the diary by itself
        state = lambda: api("GET", "/api/state").json()
        def until(f, n=60):
            for _ in range(n):
                if f(): return True
                time.sleep(.25)
            return False
        speak = lambda: (pg.click(".capture button"), time.sleep(1.5), pg.click(".capture button"))
        pg.click(".capture button"); time.sleep(1.5); shot("app-recording"); pg.click(".capture button"); ok(until(lambda: state()["logs"] and "吐了一次" in state()["logs"][0]["note"]), "spoken note reaches the diary without a save button")
        a0 = seen[-1]["contents"][0]["parts"][1]["inlineData"]; raw = base64.b64decode(a0["data"]); ok(a0["mimeType"] == "audio/wav" and raw[:4] == b"RIFF" and len(raw) > 20000, "recording sent as WAV")
        ok(until(lambda: not state()["voice"]), "recording deleted once it is written down"); ok("吐了一次" in pg.input_value("#n") and pg.inner_text('.pick button[aria-pressed=true]') == "少一點", "words and answers shown")
        pg.fill("#w", "4.12"); pg.locator("#w").blur(); shot("app-log"); ok(until(lambda: state()["logs"][0]["weight_kg"] == 4.12), "weight saves itself")
        st = state(); L = st["logs"][0]; ok(L["weight_kg"] == 4.12 and L["appetite"] == 1 and L["activity"] is None and L["tags"] == ["vomiting"], "day saved, unknown tag dropped")
        # typed words survive a page that closes at once
        pg.fill("#n", L["note"] + "\n打字補充"); pg.reload(); pg.wait_for_selector("#n"); ok(until(lambda: "打字補充" in state()["logs"][0]["note"], 12) , "typing survives an immediate reload")
        # the AI is down while speaking: the recording waits, and the next visit finishes the job
        mode["fail"] = True; speak(); pg.locator(".voice audio").wait_for(timeout=40000); shot("app-voice-waiting"); ok(state()["voice"][0]["error"] and api("GET", state()["voice"][0]["url"]).ok, "recording kept while the AI is down"); mode["fail"] = False
        pg.locator(".voice").get_by_role("button", name="重新讀取").click(); ok(until(lambda: not state()["voice"]) and state()["logs"][0]["note"].count("吐了一次") == 1, "written down later, and not twice")
        speak_id = None; mode["slow"] = True; speak(); until(lambda: state()["voice"]); pg.goto("about:blank"); mode["slow"] = False; ok(len(state()["voice"]) == 1, "page closed mid-reading leaves the recording"); pg.goto(BASE + "/app"); pg.wait_for_selector(".capture"); ok(until(lambda: not state()["voice"]), "next visit finishes it")
        L = state()["logs"][0]; api("PUT", "/api/logs/" + L["date"], data={"activity": 2}); L2 = api("GET", "/api/state").json()["logs"][0]; ok(L2["weight_kg"] == 4.12 and L2["activity"] == 2 and L2["note"] == L["note"], "one tap does not overwrite the rest")
        ok(api("PUT", "/api/logs/" + L["date"], data={"appetite": 9}).status == 400 and api("PUT", "/api/logs/" + L["date"], data={"nope); DROP": 1}).status == 400, "bad input refused")
        # photos: first one becomes the reference, later ones are compared blind
        def jpeg(seed): return base64.b64decode(pg.evaluate("async s=>{const c=document.createElement('canvas');c.width=3000;c.height=2000;const x=c.getContext('2d');x.fillStyle='hsl('+s*40+',40%,50%)';x.fillRect(0,0,3000,2000);const b=await new Promise(r=>c.toBlob(r,'image/jpeg'));return btoa(String.fromCharCode(...new Uint8Array(await b.arrayBuffer())))}", seed))
        t0 = dt.date.fromisoformat(st["today"]); save = lambda ago, i, kind="cat": api("POST", f"/api/photos?date={t0 - dt.timedelta(days=ago)}&kind={kind}", headers={"content-type": "image/jpeg"}, data=jpeg(i)).json(); up = lambda *a: api("POST", f"/api/photos/{save(*a)['id']}?lang=zh").json()
        first = up(40, 0); ok(first["comparison"] is None and first["error"] is None, "first photo kept as reference")
        for i, ago in enumerate(range(30, 2, -3)): last = up(ago, i + 1)
        ok(last["comparison"]["ref_id"] == first["id"] and last["comparison"]["signs"]["thinner"] == "now" and last["comparison"]["evidence"].startswith("這張"), "compared with the fixed reference, sides mapped back")
        ok(mode["order"] == {"A", "B"}, "photo order is shuffled"); ok(api("GET", "/api/state").json()["photo_signs"][0]["flagged"], "repeated change is reported")
        jpg = jpeg(5); jpg = jpg[:2] + b"\xff\xe1\x00\x10Exif\x00\x00GPSTEST!" + jpg[2:]
        pg.reload(); pg.wait_for_selector(".capture"); pg.locator(".capture input").nth(1).set_input_files({"name": "a.jpg", "mimeType": "image/jpeg", "buffer": jpg}); pg.locator("#toast", has_text="1 張已存到相簿").wait_for(); shot("app-after-photo")
        b0 = api("GET", "/api/album").json()["total"]; ai0 = len(api("GET", "/api/state").json()["photos"]); pg.locator(".capture input").nth(1).set_input_files([{"name": f"m{i}.jpg", "mimeType": "image/jpeg", "buffer": jpeg(i)} for i in range(6)]); pg.locator("#toast", has_text="5 張已存到相簿").wait_for()
        ok("一次最多 5 張" in pg.inner_text("#toast") and api("GET", "/api/album").json()["total"] == b0 + 5 and len(api("GET", "/api/state").json()["photos"]) == ai0 + 1, "five everyday photos at once, one of them read by the AI")
        ph = api("GET", "/api/state").json()["photos"][0]; body = api("GET", ph["url"]).body(); ok(b"GPSTEST" not in body and len(body) > 500, "location data removed before upload")

        # blood test: read, check, correct, confirm
        pdf = pg.context.new_page(); pdf.set_content("<h1>Blood test</h1><p>CREA 158 umol/L</p>"); data = pdf.pdf() + b"%" + os.urandom(2_500_000); pdf.close()
        mode["fail"] = True; r = up(4, 1, "face"); mode["fail"] = False; ok(r["error"] and api("POST", f"/api/photos/{r['id']}?lang=zh").json()["observation"]["face"], "a photo the AI could not read can be read again")
        # face photo: the model screens, the owner scores without seeing its numbers
        mode["face"] = "asleep"; r = up(3, 1, "face"); ok(r["observation"]["face"] is None, "sleeping cat is not scored")
        cut = save(2, 1, "face")["id"]; pg.reload(); pg.wait_for_selector(".capture"); one = lambda: [q for q in api("GET", "/api/state").json()["photos"] if q["id"] == cut][0]
        for _ in range(40):
            if one()["observation"]: break
            time.sleep(.25)
        ok(one()["observation"], "a reading cut off by closing the page is picked up on the next visit")
        mode["face"] = "sore"; pg.reload(); pg.wait_for_selector(".capture"); shot("app-today"); pg.locator(".capture input").first.set_input_files({"name": "f.jpg", "mimeType": "image/jpeg", "buffer": jpg}); pg.locator(".state", has_text="沒到疼痛的參考標準：3/8").wait_for(); shot("app-face-watch"); ok(True, "model's score shown straight away")
        pg.get_by_role("button", name="覺得不對？修改").first.click(); ok(pg.locator(".faceform [aria-pressed=true]").count() == 5, "correction starts from the model's answers"); shot("app-face-form")
        pg.get_by_role("button", name="瞇起來", exact=True).click(); pg.click("text=儲存修改"); pg.locator(".state", has_text="可能在痛：4/8").wait_for(); shot("app-face-high")
        ok("今天就聯絡獸醫" in pg.inner_text("main") and "AI 原本評 3/8" in pg.inner_text("main"), "one tap corrects the score and raises the warning")
        fid = [q for q in api("GET", "/api/state").json()["photos"] if q["owner_face"]][0]["id"]; ok(api("PUT", "/api/photos/" + fid, data={"parts": {"ears": 2}}).status == 400, "too few parts refused")
        pg.click("nav button:nth-child(2)"); pg.wait_for_selector("pre"); ok("4/8 (0.50), corrected by me" in pg.inner_text("pre"), "face score reaches the vet summary"); shot("app-face-trend")
        # the cartoon takes its colours from the photos; the week becomes one picture
        ok(until(lambda: state()["look"]), "cartoon coloured in by itself"); lk = state()["look"]; ok(lk["base"] == "#ab8f6b" and "nose" not in lk and mode["look"] == 2 and "look" not in state()["settings"], "only real colours are kept, face and body photo used")
        pg.click("nav button:nth-child(1)"); pg.wait_for_selector(".strip img"); ok(until(lambda: "#ab8f6b" in pg.inner_html(".mascot")), "cartoon wears them"); pg.locator(".mascot .art").click(); pg.wait_for_selector(".bubble:visible"); shot("app-mascot", False); ok(wide() <= 0, "cat and strip fit a phone")
        bx = pg.locator(".mascot .art").bounding_box(); pg.mouse.move(bx["x"] + 40, bx["y"] + 50); pg.mouse.down(); pg.mouse.move(200, 500, steps=6); up_y = pg.locator(".mascot .art").bounding_box()["y"]; shot("app-mascot-held", False); pg.mouse.up(); time.sleep(.6); b2 = pg.locator(".mascot .art").bounding_box(); print("     cat", bx, up_y, b2); ok(up_y < 520 and abs(b2["y"] - 699) < 3 and abs(b2["x"] - 160) < 12, "dragged cat lands back on the bar")
        mon = t0 - dt.timedelta(days=t0.weekday() + 7); [save((t0 - mon).days - i, i + 2, "album") for i in range(3)]; pg.reload(); pg.wait_for_selector(".weekcard"); shot("app-weekcard", False); pg.click("text=打開看"); pg.wait_for_selector("img.collage"); shot("app-week")
        sz = pg.evaluate("(async()=>{const i=document.querySelector('img.collage');await i.decode();return [i.naturalWidth,i.naturalHeight]})()"); ok(sz == [1080, 1350], "last week drawn as one picture")
        with pg.expect_download() as dl: pg.click("text=儲存圖片")
        ok(dl.value.suggested_filename.endswith(f"{mon}.jpg"), "collage can be saved"); pg.click("nav button:nth-child(1)"); ok(pg.locator(".weekcard").count() == 0, "card goes away once opened"); ok(api("GET", "/api/week?start=x").status == 400, "bad week refused")
        # photo wall: old pictures are filed under the day they were taken and never reach the model
        import struct
        ex = b"Exif\0\0MM\0*\0\0\0\x08" + struct.pack(">HHHLLL", 1, 0x8769, 4, 1, 26, 0) + struct.pack(">HHHLLL", 1, 0x9003, 2, 20, 44, 0) + b"2019:05:04 10:00:00\0"
        old_jpg = jpeg(6); old_jpg = old_jpg[:2] + b"\xff\xe1" + struct.pack(">H", len(ex) + 2) + ex + old_jpg[2:]
        kept = set(mode["models"]); mode["models"].clear(); n0 = api("GET", "/api/album").json()["total"]; pg.click("nav button:nth-child(4)"); pg.wait_for_selector(".wall img"); pg.set_input_files("#af", [{"name": f"{i}.jpg", "mimeType": "image/jpeg", "buffer": b} for i, b in enumerate([old_jpg, jpeg(7)])]); pg.locator("#toast", has_text="加入了 2 張").wait_for(); pg.locator("h3", has_text="2019年5月").wait_for(); shot("app-album")
        al = api("GET", "/api/album").json(); ok(al["total"] == n0 + 2 and al["photos"][-1]["date"] == "2019-05-04" and not mode["models"], "old photo filed by its own date, not sent to the AI"); mode["models"] |= kept; ok(not any(p["kind"] == "album" for p in api("GET", "/api/state").json()["photos"]), "wall and analysis stay apart")
        th = api("GET", al["photos"][-1]["thumb"]); ok(th.ok and b"Exif" not in api("GET", al["photos"][-1]["url"]).body(), "small copy served, EXIF dropped"); ok(ctx.browser.new_context().request.get(BASE + al["photos"][-1]["thumb"]).status == 401, "photos need sign-in")
        pg.locator(".wall button").last.click(); pg.wait_for_selector("dialog[open] img"); shot("app-album-open", False); pg.locator("dialog button", has_text="刪除").click(); pg.locator("dialog .danger").click(); pg.locator("dialog").wait_for(state="detached"); ok(api("GET", al["photos"][-1]["thumb"]).status == 404 and api("GET", "/api/album").json()["total"] == n0 + 1, "deleting removes both copies")
        pg.reload(); pg.wait_for_selector("nav"); pg.click("nav button:nth-child(3)"); pg.set_input_files("#rf", {"name": "r.pdf", "mimeType": "application/pdf", "buffer": data}); pg.wait_for_selector(".result"); shot("app-review")
        ok(seen[-1]["contents"][0]["parts"][1]["inlineData"]["mimeType"] == "application/pdf", "PDF sent for reading"); ok("小數點" in pg.inner_text("main"), "lost decimal point is flagged"); ok(not pg.query_selector("main img"), "report text cannot inject HTML")
        ok(api("GET", "/api/state").json()["reports"][0]["status"] == "draft", "nothing confirmed yet")
        ok(pg.locator(".result:visible").count() == 2 and "其他 2 項" in pg.inner_text("main"), "only the two doubtful values are shown"); k = pg.locator(".result:visible").nth(1).locator("input").nth(1); k.fill("4.1"); pg.click("button.btn:not([type=button])"); pg.locator("#toast", has_text="已儲存").wait_for()
        r = api("GET", "/api/state").json()["reports"][0]; ok(r["status"] == "confirmed" and r["results"][2]["value_si"] == 4.1 and r["results"][3]["qualifier"] == "<" and not r["auto"], "corrected values saved, hidden rows kept")
        ok(api("GET", "/api/files/report/" + r["id"]).body() == data, "original PDF round-trips")
        ok(api("POST", "/api/reports", headers={"content-type": "application/pdf"}, data=data).json().get("duplicate") is True, "same file is not added twice")
        ok(api("POST", "/api/reports", headers={"content-type": "application/pdf"}, data=b"<html>").status == 415, "disguised file refused")
        # manual entry in old units, AI failure keeps the file and can be retried
        ok(api("PUT", "/api/reports/new", data={"report_date": "2026-02-02", "clinic": "Clinic A", "results": [dict(name="CREAT", value=2.3, unit="mg/dL"), dict(name="BUN", value=34, unit="mg/dL")]}).ok, "manual entry")
        mode["fail"] = True; x = api("POST", "/api/reports", headers={"content-type": "application/pdf"}, data=data + b"\n").json(); ok(x["error"] == "ai_busy", "AI failure reported, file kept")
        mode["fail"] = False; y = api("POST", "/api/reports", headers={"content-type": "application/pdf"}, data=data + b"\n").json(); ok(y["id"] == x["id"] and not y["error"], "same file can be retried"); api("DELETE", "/api/reports/" + x["id"])
        # clean report saves itself; one differing digit does not
        good = {**LAB, "report_date": "2026-08-20", "results": [dict(LAB["results"][0], value=161), dict(LAB["results"][2], value=4.2)]}; mode["lab"] = good
        post = lambda n: api("POST", "/api/reports", headers={"content-type": "application/pdf"}, data=data + b"\n" * n).json()
        c = post(2); cr = [q for q in api("GET", "/api/state").json()["reports"] if q["id"] == c["id"]][0]; ok(c["auto_saved"] and cr["status"] == "confirmed" and cr["auto"] and len(cr["results"]) == 2, "clean report is saved without review")
        mode["second"] = {**good, "results": [dict(good["results"][0], value=151), good["results"][1]]}; e = post(3); er = [q for q in api("GET", "/api/state").json()["reports"] if q["id"] == e["id"]][0]; ok(not e["auto_saved"] and er["results"][0]["warnings"] == ["disagree"] and er["results"][1]["warnings"] == [], "a digit read differently goes to a person")
        mode["second"] = {**good, "report_date": "2026-08-26"}; f = post(4); ok(not f["auto_saved"], "unclear date goes to a person")
        mode["lab"] = mode["second"] = None; [api("DELETE", "/api/reports/" + q["id"]) for q in (c, e, f)]
        mode["fail"] = True; g = post(5); pg.reload(); pg.wait_for_selector("nav"); pg.click("nav button:nth-child(3)"); pg.click("text=核對數值"); shot("app-ai-busy"); mode["fail"] = "main"; pg.click("text=重新讀取"); pg.locator(".result:visible").nth(1).wait_for(timeout=20000)
        ok("小數點" in pg.inner_text("main"), "stored report read again, backup model covers an outage"); mode["fail"] = False; ok(any("lite" in m for m in mode["models"]) and len(mode["blood"]) == 2 and not any("lite" in m for m in mode["blood"]), "lighter model covers photos, never blood tests"); api("DELETE", "/api/reports/" + g["id"])
        # several files at once: one clean, one page without a date, one repeat
        pages = {1: good, 2: {**good, "report_date": None, "results": [dict(LAB["results"][0], code="ALT", name="ALT", value=40, unit="U/L", ref_low=12, ref_high=130)]}}; mode["pages"] = pages
        fs = [{"name": f"p{i}.pdf", "mimeType": "application/pdf", "buffer": b"%PDF-page" + str(i).encode()} for i in (1, 2)] + [{"name": "again.pdf", "mimeType": "application/pdf", "buffer": data}]
        pg.reload(); pg.wait_for_selector("nav"); pg.click("nav button:nth-child(3)"); pg.set_input_files("#rf", fs); pg.locator("#toast", has_text="1 個已存，1 個等你核對，1 個先前已加入").wait_for(timeout=20000); shot("app-batch")
        ok(pg.input_value("#rd") == "2026-08-20" and "同一批" in pg.inner_text("main") and pg.locator(".result:visible").count() == 0, "undated page borrows the batch date, asks only about that")
        pg.click("button.btn:not([type=button])"); pg.locator("#toast", has_text="已儲存").wait_for(); two = [q for q in api("GET", "/api/state").json()["reports"] if q["report_date"] == "2026-08-20"]; ok(len(two) == 2 and all(q["status"] == "confirmed" for q in two), "both files saved under one date")
        mode["pages"] = None; [api("DELETE", "/api/reports/" + q["id"]) for q in two]
        ok(len(api("GET", "/api/state").json()["reports"]) == 2, "report deleted"); pg.reload(); pg.wait_for_selector("nav"); pg.click("nav button:nth-child(3)"); pg.wait_for_selector(".multiples svg"); shot("app-labs"); body = pg.inner_text("main")
        ok("尿素輕微偏高" in body and "Dr Test" in body and "尿比重" in body and "都有涵蓋" in body and "儘快問獸醫" not in body, "printed vet comments come first, no needless alarm")
        # a test with no printed comments: type or say what the vet said, then compare
        rid = api("PUT", "/api/reports/new", data={"report_date": "2026-09-09", "clinic": "Clinic B", "results": [dict(name="Creatinine", value=240, unit="umol/L", ref_low=71, ref_high=212), dict(name="Potassium", value=3.1, unit="mmol/L", ref_low=3.5, ref_high=5.8)]}).json()["id"]
        pg.reload(); pg.wait_for_selector("nav"); pg.click("nav button:nth-child(3)"); pg.wait_for_selector("#vn"); shot("app-vet-empty"); pg.get_by_role("button", name="用說的").click(); time.sleep(1.2); pg.get_by_role("button", name="停止").click(); pg.wait_for_selector("#vn"); pg.locator(".vetform button:not([disabled])", has_text="用說的").wait_for()
        ok(pg.input_value("#vn") == "醫生說腎指數高一點", "vet's words can be spoken"); pg.click("text=儲存醫生說明"); pg.locator(".state", has_text="可以再問醫生").wait_for(); body = pg.inner_text("main"); shot("app-vet-gap")
        ok("Potassium 3.1 ▼：醫生的說明沒有提到" in body and "Creatinine 240 ▲：醫生" not in body, "only the result the vet left out is raised")
        # an older test keeps its own comments, and they stay reachable after a newer upload
        old = [r for r in api("GET", "/api/state").json()["reports"] if (r["vet_info"] or {}).get("has_interpretation")][0]["report_date"]
        pg.select_option("#ld", old); body = pg.inner_text("main"); shot("app-vet-old"); ok("尿素輕微偏高" in body and "醫生說腎指數高一點" not in body, "older test shows its own vet comments")
        pg.select_option("#ld", "2026-09-09"); ok("醫生說腎指數高一點" in pg.inner_text("main"), "back to the latest test")
        mode["fail"] = True; z = api("PUT", "/api/vet/" + rid, data={"note": "改過的說明"}).json(); mode["fail"] = False; ok(z["compared"] is False and [q for q in api("GET", "/api/state").json()["reports"] if q["id"] == rid][0]["vet_note"] == "改過的說明", "vet note kept when the AI is down"); api("DELETE", "/api/reports/" + rid)
        # three days, then weekly weights with a decline, then the daily job
        for i, ago in enumerate([100, 99, 98] + list(range(91, 0, -7))): api("PUT", f"/api/logs/{t0 - dt.timedelta(days=ago)}", data={"weight_kg": round(4.4 + [.03, -.04, .01, .05, -.02][i % 5] - max(0, i - 6) * .03, 2)})
        a = api("GET", "/api/state").json()["analysis"]["weight"]; ok(a["status"] == "trend_down", "decline detected from " + str(a["onset_date"]))
        urllib.request.urlopen(BASE + "/cdn-cgi/handler/scheduled").read(); ex = api("GET", "/api/export").json(); ok(len(ex["alerts"]) >= 1, "alert history kept, export works")
        api("PUT", "/api/settings", data={"cat_name": "測試貓", "ref_weight": "4.4", "scale": "pet"}); pg.reload(); pg.wait_for_selector("nav"); pg.click("nav button:nth-child(2)"); pg.wait_for_selector("figure svg"); shot("app-trends"); ok("給獸醫的摘要" in pg.inner_text("main") and "Questions I would like to ask" in pg.inner_text("main"), "vet summary with questions"); pg.click("nav button:nth-child(5)"); shot("app-settings"); ok(wide() <= 0, "settings fit a phone")
        pg.set_viewport_size({"width": 1200, "height": 900}); pg.emulate_media(color_scheme="dark"); pg.goto(BASE + "/demo"); pg.wait_for_selector("figure svg"); f = pg.locator("figure svg").first.bounding_box(); pg.mouse.move(f["x"] + f["width"] * .7, f["y"] + 100); shot("demo-desktop-dark", False)
        pg.goto(BASE + "/app"); pg.wait_for_selector("nav"); pg.click(".top .link:last-child"); pg.wait_for_selector("#pc"); ok(api("GET", "/api/state").status == 401, "sign out")
        codes = [api("POST", "/api/login", data={"passcode": "no"}).status for _ in range(9)]; ok(codes[-1] == 429, "repeated guesses are blocked")
        ok(not errs, "no browser errors " + str(errs[:3])); br.close()
finally:
    import signal; os.killpg(srv.pid, signal.SIGTERM)
print("failures:", ok.bad); sys.exit(bool(ok.bad))
