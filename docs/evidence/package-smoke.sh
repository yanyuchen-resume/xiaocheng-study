set -eu
testDir=$(mktemp -d)
python3 -m zipfile -e "${1:-/mnt/data/study-app.zip}" "$testDir"
python3 "$testDir/xiaocheng-study/start.py" --no-open &
server=$!
trap 'kill "$server" 2>/dev/null || true' EXIT
sleep 1
kill -0 "$server"

node --input-type=module <<'JS'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const b=await chromium.launch({executablePath:process.env.CHROMIUM})
const c=await b.newContext({viewport:{width:390,height:844}})
const p=await c.newPage(),errors=[]
p.on('pageerror',e=>errors.push(e.message))
p.setDefaultTimeout(7000)
await p.goto('http://127.0.0.1:4173/')
await p.getByText("跳过，先用本地功能").click()
await p.evaluate(async()=>{await navigator.serviceWorker.ready})
await c.setOffline(true)
await p.reload()
await p.click('#nav-study')
await p.getByText('会计学原理').click()
await p.getByRole('button',{name:'添加或引用资料'}).click()
const doc=await b.newPage()
await doc.setContent('<p>STUDY OFFLINE</p>')
await p.getByLabel('导入资料').setInputFiles({name:'offline.pdf',mimeType:'application/pdf',buffer:await doc.pdf()})
await p.getByText('阅读',{exact:true}).click()
assert.match(await p.locator('article').innerText(),/STUDY OFFLINE/)
assert.deepEqual(errors,[])
console.log('PASS extracted ZIP, Python loopback launcher, offline reload, offline PDF worker/text reading. No page errors.')
await b.close()
JS
