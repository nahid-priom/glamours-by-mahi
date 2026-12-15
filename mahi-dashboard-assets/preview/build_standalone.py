from pathlib import Path
import base64,re,json
p=Path(__file__).resolve().parent.parent
s=(p/'index.html').read_text();css='\n'.join((p/'css'/n).read_text() for n in ('tokens.css','dashboard.css'));s=re.sub(r'<link rel="stylesheet" href="css/[^\"]+">','',s).replace('</head>','<style>'+css+'</style></head>');js=(p/'js/dashboard.js').read_text();assets={x.stem:'data:image/svg+xml;base64,'+base64.b64encode(x.read_bytes()).decode() for x in (p/'illustrations').glob('*.svg')};s=re.sub(r'illustrations/(\w+)\.svg',lambda m:assets[m[1]],s);js=js.replace('illustrations/${art}.svg','${embeddedIllustrations[art]}');s=s.replace('<script src="js/dashboard.js"></script>','<script>const embeddedIllustrations='+json.dumps(assets)+';\n'+js+'</script>');(p/'preview'/'standalone.html').write_text(s)
