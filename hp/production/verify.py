import http.client,sys,urllib.parse
ip,host=sys.argv[1:]
def check(path,expected,method='GET',name=host,proto='https'):
    conn=http.client.HTTPConnection(ip,8080,timeout=7)
    conn.request(method,path,headers={'Host':name,'X-Forwarded-Proto':proto})
    res=conn.getresponse()
    conn.close()
    if res.status not in expected: sys.exit(f'Production check failed for {path.split("?")[0]} ({res.status})')
    return res.getheader('Location','')
check('/',[200])
check('/',[403],name='localhost')
check('/',[308],proto='http')
check('/rest/v1/devices',[401])
check('/pilot/lights/test/on',[403],'POST')
check('/rest/v1/rpc/set_device_favorite',[403],'POST')
check('/auth/v1/signup',[403],'POST')
location=check('/auth/v1/authorize?provider=google&redirect_to=https%3A%2F%2F'+host+'%2Fauth',[302,303,307])
url=urllib.parse.urlsplit(location)
if url.hostname!='accounts.google.com' or urllib.parse.parse_qs(url.query).get('redirect_uri')!=['https://'+host+'/auth/v1/callback']:
    sys.exit('Unexpected Google login redirect')
check('/rest/v1/automations',[403])
check('/rest/v1/rpc/manage_guest',[403],'POST')
check('/functions/v1/cta-arrivals',[401])
print('Production origin verified. Google redirect prepared. Public route unchanged.')
