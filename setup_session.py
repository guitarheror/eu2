"""Run locally; never commit the produced secret. Stop on challenge or rate limit."""
from getpass import getpass
from pathlib import Path
from instagrapi import Client
import json, os
p=Path('ig.secret.json')
if p.exists():
    raise SystemExit('Já existe ig.secret.json. Renomeie ou remova manualmente se desejar reconectar.')
username=input('Seu usuário do Instagram: ').strip()
password=getpass('Senha (não será armazenada): ')
code=getpass('Código 2FA atual, se aplicável (Enter se não usa): ').strip()
try:
    cl=Client()
    cl.login(username,password,verification_code=code)
    cl.account_info()
    fd=os.open(p,os.O_CREAT|os.O_EXCL|os.O_WRONLY,0o600)
    with os.fdopen(fd,'w',encoding='utf8') as f:
        json.dump(cl.get_settings(),f,separators=(',',':'),ensure_ascii=True)
    print('Sessão criada em ig.secret.json. É uma credencial sensível; use apenas nas variáveis privadas do servidor.')
except Exception as e:
    print('Login não concluído:',type(e).__name__,'. Não repita sucessivamente. Verifique sua conta no aplicativo oficial.')
    raise SystemExit(1)
finally:
    del password,code
