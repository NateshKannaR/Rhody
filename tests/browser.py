"""Run against an isolated local server and a disposable database."""
from playwright.sync_api import sync_playwright
import os
import uuid

with sync_playwright() as client:
    browser = client.chromium.launch(executable_path=os.getenv('CHROME', '/usr/bin/chromium'), args=['--no-sandbox'])
    for width in [390,1440]:
        page = browser.new_page(viewport={'width':width,'height':900})
        page.set_default_timeout(14000)
        errors = []
        page.on('pageerror', lambda e: errors.append(e.stack or str(e)))
        page.goto(os.getenv('RHODY_TEST_URL','http://localhost:3000/'),wait_until='domcontentloaded')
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
        page.wait_for_function("document.querySelector('#bikePicker').options.length === 1")
        page.evaluate("document.querySelector('#addBike input').value='Tourer'; document.querySelector('#addBike').requestSubmit()")
        page.wait_for_function("!!document.querySelector('#bikePicker').value && !document.querySelector('#bikePicker').disabled")
        page.evaluate('openFuelLogModal()')
        for field,value in [('odo','200'),('litres','8'),('cost','900')]:
            page.fill('#fillDialog [name='+field+']',value)
        page.click('#fillDialog [name=save]')
        page.wait_for_function("document.querySelector('#fuelHistory').textContent.includes('900')")
        page.evaluate('triggerCrashDetection(4.2,78.5,true)')
        page.evaluate('dispatchCrashEmergency()')
        assert page.evaluate("apiRequest('/api/telemetry/advanced-metrics').then(r=>r.recentCrashes.length)") == 0
        page.evaluate('''() => {
          const form=document.querySelector('#serviceSchedule');
          form.elements.interval.value='500';
          form.elements.source.value='Test manual';
          form.elements.last.value='100';
          form.requestSubmit();
        }''')
        page.wait_for_function("document.querySelector('#serviceSchedule output').textContent.includes('400 km remaining')")
        page.evaluate("chooseBike('')")
        assert '900' not in page.locator('#fuelHistory').text_content()
        page.evaluate("switchMainView('parenting')")
        page.fill('#groupRide input','Test meeting')
        page.click('#groupRide [value=create]')
        page.get_by_text('End for everyone',exact=True).click()
        page.wait_for_selector('#groupRide input')
        page.evaluate('''async () => {
          for (const i of [1,2]) {
            const startTime=Date.now()-10000*i;
            const pending={trip:{title:'Fixture '+i,startTime,distance:i,duration:3,_id:'trip_'+crypto.randomUUID()},
              points:[0,1,2,3].map(j=>({timestamp:startTime+1000*j,speedKmh:j*5,latitude:20+j/10000,longitude:73}))};
            if(i===1) await apiRequest('/api/trips/sync',{method:'POST',body:JSON.stringify(pending)});
            else await rideStore('readwrite',s=>s.put(pending,[currentAuthUser.id,pending.trip._id]));
          }
        }''')
        page.reload(wait_until='domcontentloaded')
        page.wait_for_selector('#platformEntryModal',state='hidden')
        page.evaluate("switchMainView('trips')")
        page.get_by_text('Retry upload',exact=True).click()
        page.wait_for_function("allTripsCache.length===2 && completedSamples.length===4")
        page.evaluate("switchMainView('analysis'); loadTripForAnalysis(allTripsCache[0]._id)")
        page.wait_for_function("completedSamples.length === 4")
        page.fill('#copilotQuery input','How far this week?')
        page.click('#copilotQuery button')
        assert '3.0 km' in page.locator('#copilotQuery output').text_content()
        page.select_option('#compareRide',index=1)
        page.wait_for_function("document.querySelector('#comparison').textContent.includes('Fixture 2')")
        assert not errors, errors
        print(width,'passed')
        page.close()
    browser.close()
