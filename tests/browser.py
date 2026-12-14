"""Run against an isolated local server and a disposable database."""
from playwright.sync_api import sync_playwright
import os
import uuid

with sync_playwright() as client:
    browser = client.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'), args=['--no-sandbox'])
    for width in [390,1440]:
        page = browser.new_page(viewport={'width':width,'height':900})
        page.set_default_timeout(5000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto('http://localhost:3000/',wait_until='domcontentloaded')
        page.wait_for_selector('.hero')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        if os.getenv('SCREENSHOTS'):
            page.screenshot(path=f'screenshots/home-{width}.jpg',quality=82)
        page.locator('.primary').click()
        page.locator('.timeline button').first.click()
        page.wait_for_function("document.querySelector('.timeline input').value > 0")
        page.locator('.timeline button').first.click()
        page.locator('.timeline select').select_option('4')
        page.locator('.timeline input').press('End')
        page.locator('#rideReplay summary').click()
        page.locator('.events button').first.click()
        with page.expect_download() as download:
            page.locator('.report').click()
        assert download.value.suggested_filename == 'simulation.txt'
        page.locator('#checkIn').click()
        page.locator('#checkIn').click()
        assert page.locator('#checkState').inner_text() == 'Sharing off'
        page.get_by_text('Create account',exact=True).click()
        page.wait_for_selector('#authRegEmail')
        page.fill('#authRegEmail',uuid.uuid4().hex+'@example.org')
        page.fill('#authRegName','Test Rider')
        page.fill('#authRegPassword',uuid.uuid4().hex)
        page.click('#authRegBtn')
        page.wait_for_function("!!localStorage.getItem('rhody_auth_token')")
        page.wait_for_selector('#platformEntryModal',state='hidden')
        page.evaluate('openFuelLogModal()')
        for field,value in [('odo','200'),('litres','8'),('cost','900')]:
            page.fill('#fillDialog [name='+field+']',value)
        page.click('#fillDialog [name=save]')
        page.wait_for_function("document.querySelector('#fuelHistory').textContent.includes('900')")
        page.evaluate('triggerCrashDetection(4.2,78.5,true)')
        page.evaluate('dispatchCrashEmergency()')
        assert page.evaluate("apiRequest('/api/telemetry/advanced-metrics').then(r=>r.recentCrashes.length)") == 0
        assert not errors, errors
        print(width,'passed')
        page.close()
    browser.close()
