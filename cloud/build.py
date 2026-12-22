from pathlib import Path
import json
root = Path(__file__).resolve().parents[1]
assets = {'/'+name:[mime,(root/'dist'/name).read_text(encoding='utf8')] for name,mime in
          [('index.html','text/html'),('style.css','text/css'),('app.js','text/javascript')]}
assets['/dashboard']=['text/html',(root/'dist/dashboard.html').read_text(encoding='utf8')]
print('const assets='+json.dumps(assets)+';')
print((root/'cloud/worker.mjs').read_text(encoding='utf8'))
