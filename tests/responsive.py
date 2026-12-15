"""Run with python tests/responsive.py against a local npm start. No database needed."""
import os
from playwright.sync_api import sync_playwright

def respond(route):
    url = route.request.url
    if not url.startswith('http://127.0.0.1:3000/'):
        return route.abort()
    if '/api/' not in url:
        return route.continue_()
    data = {'requests': [], 'user': {'id':'fixture', 'role':'rider', 'name':'Sample Rider', 'email':'rider@example.org'}}
    if '/api/v1/bikes' in url:
        data = []
    if 'bike-management' in url:
        data = {'data': {'specs':{}, 'components':{}, 'documents':{}, 'serviceHistory':[]}}
    if url.endswith('/api/trips'):
        data = [{'id':'ride', 'startTime':1700000000000, 'distance':12, 'duration':1200}]
    route.fulfill(json=data)

with sync_playwright() as client:
    browser = client.chromium.launch(executable_path=os.getenv('CHROME','/usr/bin/chromium'), args=['--no-sandbox'])
    page = browser.new_page()
    errors = []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.route('**/*', respond)
    page.add_init_script("localStorage.setItem('rhody_auth_token', 'fixture')")
    page.goto('http://127.0.0.1:3000/index.html',wait_until='domcontentloaded')
    page.wait_for_selector('#platformEntryModal',state='hidden')
    page.add_style_tag(content='*{animation:none!important;transition:none!important}')
    for width in (320,390,640,768,820,1024,1280,1536):
        page.set_viewport_size({'width':width,'height':800})
        if width < 1240:
            page.click('#toolsToggle')
            assert page.is_visible('#btnHeaderLogout')
            page.keyboard.press('Escape')
            assert not page.is_visible('#accountTools')
        for view in ('Dashboard','Trips','Analysis','Settings','Parenting'):
            tab = ('#mobileTab' if width < 800 else '#navTab') + view
            page.click(tab)
            assert page.is_visible('#view' + view)
            assert page.locator(tab).get_attribute('aria-current') == 'page'
            assert page.evaluate('document.documentElement.scrollWidth <= innerWidth'), (width,view)
        print(width, 'passed')
    assert not errors, errors
    browser.close()
