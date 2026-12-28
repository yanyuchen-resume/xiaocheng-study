"""Run from repo root, Python Playwright + Chromium. No outbound connections."""
import json,glob
from pathlib import Path
from playwright.sync_api import sync_playwright
out=Path('docs/baseline')
def run(b,pattern):
    p=b.new_page(viewport=dict(width=390,height=844),timezone_id='Asia/Shanghai')
    p.route('**/*',lambda r:r.abort() if not r.request.url.startswith('file:') else r.continue_())
    p.on("pageerror",lambda err:print(str(err)))
    p.clock.set_fixed_time("2026-12-28T08:30:00+08:00")
    p.goto(Path(glob.glob('../.dsh-go/uploads/'+pattern)[0]).resolve().as_uri())
    return p
with sync_playwright() as pw:
    b=pw.chromium.launch(executable_path=glob.glob('/root/.cache/ms-playwright/chromium_headless_shell-*/**/chrome-headless-shell',recursive=True)[0])
    p=run(b,'*课表*html')
    data=p.evaluate("""()=>({segments:parseWeeks('2-3,8-16'),odd:[1,2].map(w=>inWeek({w:[1,16],odd:true},w)),combined:[1,2].map(w=>inWeek({seg:[[1,16]],odd:true},w)),week:weekOf(TERM.start),sampleLast:parseAny(SAMPLE).courses.at(-1),ics:JSON.stringify(buildICS()).includes("BEGIN:VEVENT")})""")
    p=run(b,'*Study*html')
    for w,h in [(390,844),(1280,900)]:
        p.set_viewport_size(dict(width=w,height=h))
        for t in ['today','schedule','study','settings']:
            p.locator('#nav-'+t).click(timeout=3000)
            p.wait_for_timeout(440)
            p.screenshot(path=out/f'{w}-{t}.png',animations='disabled')
    data.update(p.evaluate("""()=>{localStorage.setItem(STORAGE_KEY,JSON.stringify({courses:[{name:'数据结构-测试'}]}))
    state.settings.apiKey='test-marker'
    let leaked=false
    triggerDownload=(f,c)=>{leaked=c.includes('test-marker')}
    openSettingSheet('backup')
    document.querySelector('[data-action=export-json]').click()
    uploadTarget={kind:'textbook',subjectId:state.subjects[0].id}
    return {replaced:!loadState().courses.some(c=>c.name==='数据结构-测试'),leaked,weekFixed:state.meta.currentWeek,accountingGetsCalculus:generateSimulatedTutorReply({name:'会计学'},'练习').includes('tan')}}"""))
    p.locator('#material-file-input').set_input_files(dict(name='audit.txt',mimeType='text/plain',buffer=b'body-marker'))
    data['bodySaved']=p.evaluate("JSON.stringify(state).includes('body-marker')")
    print(data)
    (out/'probes.json').write_text(json.dumps(data,ensure_ascii=False,indent=2))
    b.close()
