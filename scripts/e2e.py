"""Whole journey in a real browser against a fake GitHub and a fake holiday service, both in memory.

    npm run build && npx vite preview --port 4174 &
    python3 scripts/e2e.py [folder for screenshots]
"""
import base64
import hashlib
import json
import os
import re
import sys
from datetime import date
from pathlib import Path

from playwright.sync_api import expect, sync_playwright

# To try a fork: GITHUB_REPOSITORY=someone/vacaciones for the build and for this script
OWNER, REPO = os.environ.get('GITHUB_REPOSITORY', 'rgbarco99/vacaciones').split('/')
AUTH = 'auth.json' if OWNER == 'rgbarco99' else f'auth-{OWNER.lower()}.json'
BASE = f'http://localhost:4174/{REPO}/'
PASSWORD, NEW_PASSWORD = 'quince días en agosto', 'otra contraseña distinta'
SHOTS = Path(sys.argv[1]) if len(sys.argv) > 1 else None
YEAR = date.today().year + 1  # next year: no day of it is gone yet

HOLIDAYS = {
    '28079': [('01-01', 'Año Nuevo', 'national'), ('01-06', 'Epifanía del Señor', 'national'), ('05-01', 'Fiesta del Trabajo', 'national'), ('05-15', 'San Isidro Labrador', 'local'), ('10-12', 'Fiesta Nacional de España', 'national'), ('11-09', 'Nuestra Señora de la Almudena', 'local'), ('12-08', 'Inmaculada Concepción', 'national'), ('12-25', 'Natividad del Señor', 'national')],
    '46250': [('01-01', 'Año Nuevo', 'national'), ('01-06', 'Epifanía del Señor', 'national'), ('01-22', 'San Vicente Mártir', 'local'), ('05-01', 'Fiesta del Trabajo', 'national'), ('10-09', 'Día de la Comunitat Valenciana', 'regional'), ('10-12', 'Fiesta Nacional de España', 'national'), ('12-08', 'Inmaculada Concepción', 'national'), ('12-25', 'Natividad del Señor', 'national')],
}
TOWNS = [('28079', 'Madrid', 'Madrid', 'ES-MD'), ('46250', 'València', 'Valencia', 'ES-VC'), ('28065', 'Getafe', 'Madrid', 'ES-MD')]


class FakeGitHub:
    def __init__(self):
        self.mFiles, self.aCommits = {}, []
        self.bCollide = False  # someone else saves right before the next write
        self.bLate = False  # Pages has not published the access file
        self.bLimited = False  # GitHub does not answer without a token
        self.bPrivate = False

    def handle(self, oRoute):
        oRequest = oRoute.request
        oHeaders = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*', 'access-control-expose-headers': 'etag'}
        answer = lambda iStatus, oBody=None, **mMore: oRoute.fulfill(status=iStatus, headers={**oHeaders, **mMore}, body='' if oBody is None else json.dumps(oBody))
        if oRequest.method == 'OPTIONS':
            return answer(204)
        # Anyone can read the public repository
        bPublic = oRequest.method == 'GET' and f'/{REPO}/contents/' in oRequest.url and 'authorization' not in oRequest.headers
        if bPublic and self.bLimited:
            return answer(403, {'message': 'API rate limit exceeded'})
        if not bPublic and oRequest.headers.get('authorization') != 'Bearer github_pat_prueba':
            return answer(401, {'message': 'Bad credentials'})
        sPath = oRequest.url.split(f'/repos/{OWNER}/')[1].split('?')[0]
        if '/contents/' not in sPath:
            return answer(200, {'permissions': {'push': True}, 'private': self.bPrivate and sPath.endswith('-data')})
        oFile = self.mFiles.get(sPath)
        if oRequest.method == 'GET':
            if not oFile:
                return answer(404, {'message': 'Not Found'})
            if 'raw' in oRequest.headers.get('accept', ''):
                return oRoute.fulfill(status=200, headers=oHeaders, body=oFile['text'])
            if oRequest.headers.get('if-none-match') == oFile['sha']:
                return answer(304)
            return answer(200, {'content': base64.b64encode(oFile['text'].encode()).decode(), 'sha': oFile['sha']}, etag=oFile['sha'])
        oBody = json.loads(oRequest.post_data)
        if self.bCollide and oFile:
            self.bCollide = False
            oFile['sha'] = 'saved-by-another-device'
        if (oFile or {}).get('sha') != oBody.get('sha'):
            self.aCommits.append('409')
            return answer(409, {'message': 'does not match'})
        sText = base64.b64decode(oBody['content']).decode()
        self.mFiles[sPath] = {'text': sText, 'sha': hashlib.sha1((sText + str(len(self.aCommits))).encode()).hexdigest()}
        self.aCommits.append(oBody['message'])
        answer(200, {'content': {'sha': self.mFiles[sPath]['sha']}})


def holidays(oRoute):
    oHeaders = {'access-control-allow-origin': '*'}
    oFound = re.search(r'/v1/(\d+)/municipio/(\d+)', oRoute.request.url)
    if not oFound:
        return oRoute.fulfill(status=200, headers=oHeaders, body=json.dumps({'municipalities': [dict(zip(('ine', 'name', 'province_name', 'ccaa_iso'), oTown)) for oTown in TOWNS]}))
    iYear, sIne = int(oFound[1]), oFound[2]
    if iYear > YEAR:
        return oRoute.fulfill(status=404, headers=oHeaders, body='{}')
    oRoute.fulfill(status=200, headers=oHeaders, body=json.dumps({'year': iYear, 'holidays': [{'date': f'{iYear}-{sDay}', 'name': {'es': sName}, 'level': sLevel, 'source': {'url': 'https://www.boe.es/'}} for sDay, sName, sLevel in HOLIDAYS[sIne]]}))


def abroad(oRoute):
    """France and Germany in one service, India in another: this year with its states, the next one only the government."""
    oHeaders = {'access-control-allow-origin': '*'}
    answer = lambda oBody: oRoute.fulfill(status=200, headers=oHeaders, body=json.dumps(oBody))
    if oFound := re.search(r'/Holidays/(\w+)/(\d+)', oRoute.request.url):
        sCode, sYear = oFound[1], oFound[2]
        day = lambda sDay, sName, aRegions=None: {'date': f'{sYear}-{sDay}', 'name': sName, 'countryCode': sCode, 'nationalHoliday': not aRegions, 'subdivisionCodes': aRegions, 'holidayTypes': ['Public']}
        mLists = {'FR': [day('05-01', 'Labour Day'), day('07-14', 'Bastille Day'), day('12-25', 'Christmas Day')], 'DE': [day('01-06', 'Epiphany', ['DE-BY', 'DE-BW']), day('05-01', 'Labour Day'), day('10-03', 'German Unity Day'), day('10-31', 'Reformation Day', ['DE-HH', 'DE-HB']), day('12-25', 'Christmas Day')], 'GB': [day('08-30', 'Summer Bank Holiday', ['GB-ENG', 'GB-WLS']), day('12-25', 'Christmas Day')]}
        return answer(mLists[sCode]) if sCode in mLists else oRoute.fulfill(status=204, headers=oHeaders)
    oFound = re.search(r'/(\d+)/IN/(\w+)/holidays', oRoute.request.url)
    if not oFound or (oFound[2] != 'central' and int(oFound[1]) >= YEAR):
        return oRoute.fulfill(status=404, headers=oHeaders, body='404')
    answer({'country': 'IN', 'data': [{'name': sName, 'date': f'{oFound[1]}-{sDay}', 'type': sType} for sDay, sName, sType in [('01-26', 'Republic Day', 'gazetted_holiday'), ('10-29', 'Diwali (Deepavali)', 'gazetted_holiday'), ('10-18', 'Karaka Chaturthi', 'restricted_holiday'), ('12-25', 'Christmas Day', 'gazetted_holiday')]]})


def device(oBrowser, oGitHub, **mOptions):
    oContext = oBrowser.new_context(**{'viewport': {'width': 390, 'height': 844}, 'has_touch': True, 'is_mobile': True, 'locale': 'es-ES', 'service_workers': 'block', **mOptions})
    oPage = oContext.new_page()
    oPage.aErrors = []
    oPage.on('pageerror', lambda oError: oPage.aErrors.append(str(oError)))
    oPage.on('console', lambda oMessage: oPage.aErrors.append(oMessage.text) if oMessage.type == 'error' and 'Failed to load' not in oMessage.text else None)
    oContext.route('https://api.github.com/**', oGitHub.handle)
    oContext.route('https://festivos.io/**', holidays)
    oContext.route('https://date.nager.at/**', lambda oRoute: oRoute.abort())
    oContext.route('https://klakhotia96.github.io/**', lambda oRoute: oRoute.abort())
    oContext.route('https://nagerholidays.com/**', abroad)
    oContext.route('https://raw.githubusercontent.com/**', abroad)

    def auth(oRoute):
        oFile = None if oGitHub.bLate else oGitHub.mFiles.get(f'{REPO}/contents/public/config/{AUTH}')
        oRoute.fulfill(status=200 if oFile else 404, body=oFile['text'] if oFile else '')
    oContext.route(re.compile(rf'localhost.*/config/{re.escape(AUTH)}'), auth)
    return oContext, oPage


def shot(oPage, sName):
    if SHOTS:
        oPage.screenshot(path=SHOTS / f'{sName}.png')


def day(oPage, sDay, sView='month'):
    return oPage.locator(f'.layer--{sView} .is-current [data-day="{sDay}"]')


def middle(oLocator):
    oBox = oLocator.bounding_box()
    return {'x': oBox['x'] + oBox['width'] / 2, 'y': oBox['y'] + min(24, oBox['height'] / 2)}


def slide(oPage, aFrom, aTo, iSteps=10):
    """Fingers that go from some points to others."""
    oTouch = oPage.context.new_cdp_session(oPage)
    send = lambda sType, aPoints: oTouch.send('Input.dispatchTouchEvent', {'type': sType, 'touchPoints': [{**oPoint, 'id': i} for i, oPoint in enumerate(aPoints)]})
    send('touchStart', aFrom)
    for i in range(1, iSteps + 1):
        send('touchMove', [{sAxis: oStart[sAxis] + (oEnd[sAxis] - oStart[sAxis]) * i / iSteps for sAxis in 'xy'} for oStart, oEnd in zip(aFrom, aTo)])
        oPage.wait_for_timeout(16)
    send('touchEnd', [])
    oPage.wait_for_timeout(700)


def draw(oPage, sFrom, sTo):
    slide(oPage, [middle(day(oPage, sFrom))], [middle(day(oPage, sTo))])


def next_year(oPage):
    """In December it may open there by itself."""
    expect(oPage.locator('.stage')).to_be_visible()
    if str(YEAR) not in oPage.get_by_role('heading', level=1).inner_text():
        oPage.get_by_role('button', name='Año siguiente').click()
    title(oPage, str(YEAR))
    oPage.wait_for_timeout(600)


tool = lambda oPage, sName: oPage.get_by_role('toolbar').get_by_role('button', name=sName)
left = lambda oPage, sText: expect(oPage.locator('.counter-words .sr-only')).to_have_text(sText)
title = lambda oPage, sText: expect(oPage.get_by_role('heading', level=1)).to_have_text(re.compile(rf'^\s*{sText}\s*$'))


with sync_playwright() as p:
    oBrowser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    oGitHub = FakeGitHub()

    # 1. First run. It refuses a wrong token, and a data repository that anyone can read
    oPhone, oPage = device(oBrowser, oGitHub)
    oPage.goto(BASE)
    expect(oPage.get_by_text('Primera vez')).to_be_visible()
    oPage.get_by_label('Contraseña, 12').fill(PASSWORD)
    oPage.wait_for_timeout(600)
    shot(oPage, 'setup')
    oPage.get_by_label('Repítela').fill(PASSWORD)
    oPage.get_by_label('Token').fill('github_pat_mal')
    oPage.get_by_role('button', name='Empezar').click()
    expect(oPage.get_by_role('alert')).to_contain_text('no es válido')
    oPage.get_by_label('Token').fill('github_pat_prueba')
    oPage.get_by_role('button', name='Empezar').click()
    expect(oPage.get_by_role('alert')).to_contain_text(f'{REPO}-data es público')
    assert not oGitHub.mFiles
    oGitHub.bPrivate = True
    oPage.get_by_role('button', name='Empezar').click()
    sCode = oPage.locator('.access-code').inner_text()
    oPage.get_by_label('Lo he guardado').check()
    oPage.get_by_role('button', name='Entrar').click()

    # 2. Where and how many days, in a sentence
    expect(oPage.get_by_role('heading', name='Para empezar')).to_be_visible()
    oPage.wait_for_timeout(500)
    shot(oPage, 'welcome')
    oPage.get_by_label('Días de vacaciones al año').fill('23')
    oPage.get_by_label('Días de vacaciones al año').press('Enter')
    oPage.get_by_role('button', name='Listo').click()
    expect(oPage.get_by_role('heading', name='Para empezar')).to_have_count(0)
    next_year(oPage)
    left(oPage, '23')
    expect(day(oPage, f'{YEAR}-05-15', 'year')).to_have_class(re.compile('is-holiday'))
    expect(oPage.locator('.agenda li', has_text='San Isidro')).to_contain_text('festivo local')
    oPage.wait_for_timeout(1500)
    sRemote = oGitHub.mFiles[f'{REPO}-data/contents/data/vacaciones.enc.json']['text']
    assert set(json.loads(sRemote)) == {'iv', 'data'} and 'Isidro' not in sRemote and 'days' not in sRemote
    assert PASSWORD not in json.dumps(oGitHub.mFiles) and 'github_pat' not in json.dumps(oGitHub.mFiles) and sCode not in json.dumps(oGitHub.mFiles)

    # 3. A pen, a month and a finger. Weekends and holidays inside the stroke are not spent
    tool(oPage, 'Vacaciones').tap()
    oPage.get_by_role('button', name=f'octubre de {YEAR}').tap()
    oPage.wait_for_timeout(900)
    title(oPage, f'Octubre {YEAR}')
    iWorked = sum(1 for i in range(4, 16) if date(YEAR, 10, i).weekday() < 5 and i != 12)
    draw(oPage, f'{YEAR}-10-04', f'{YEAR}-10-15')
    left(oPage, str(23 - iWorked))
    shot(oPage, 'drawn')
    oPage.get_by_role('button', name='Deshacer').tap()
    left(oPage, '23')
    draw(oPage, f'{YEAR}-10-15', f'{YEAR}-10-04')  # also backwards
    left(oPage, str(23 - iWorked))
    sSingle = next(f'{YEAR}-10-{i}' for i in range(18, 25) if date(YEAR, 10, i).weekday() == 2)
    day(oPage, sSingle).tap()
    left(oPage, str(22 - iWorked))
    day(oPage, sSingle).tap()  # the same tap takes it away
    left(oPage, str(23 - iWorked))

    # 4. The rubber, and an event of several days
    tool(oPage, 'Goma').tap()
    draw(oPage, f'{YEAR}-10-04', f'{YEAR}-10-15')
    left(oPage, '23')
    oPage.get_by_role('button', name='Deshacer').tap()
    tool(oPage, 'Evento').tap()
    draw(oPage, f'{YEAR}-10-19', f'{YEAR}-10-21')
    oPage.get_by_label('Qué es').fill('Entrega')
    oPage.wait_for_timeout(500)
    shot(oPage, 'event')
    oPage.get_by_role('button', name='Añadir evento').tap()
    expect(oPage.locator('dialog.sheet')).to_have_count(0)
    expect(oPage.locator('.layer--month .is-current .labels')).to_contain_text('Entrega')

    # 5. Nothing in the hand: a day opens, with its note and half a day
    tool(oPage, 'Evento').tap()
    day(oPage, sSingle).tap()
    oPage.get_by_role('radio', name='Permiso').check()
    oPage.get_by_label('Solo medio día').check()
    oPage.get_by_label('Nota').fill('Médico a las 10')
    shot(oPage, 'day')
    oPage.get_by_role('button', name='Guardar', exact=True).tap()
    expect(oPage.locator('dialog.sheet')).to_have_count(0)
    expect(tool(oPage, 'Permiso')).to_contain_text('0,5 usados')
    assert 'Médico a las 10' in day(oPage, sSingle).get_attribute('aria-label')

    # 6. Fingers: sideways changes month, two together go away to the year and come back
    slide(oPage, [{'x': 330, 'y': 420}], [{'x': 60, 'y': 425}], 6)
    title(oPage, f'Noviembre {YEAR}')
    slide(oPage, [{'x': 60, 'y': 300}, {'x': 330, 'y': 500}], [{'x': 170, 'y': 380}, {'x': 215, 'y': 420}])
    title(oPage, str(YEAR))
    oBox = oPage.locator(f'.layer--year .is-current [data-month="{YEAR * 12 + 4}"]').bounding_box()
    oAt = {'x': oBox['x'] + oBox['width'] / 2, 'y': oBox['y'] + oBox['height'] / 2}
    slide(oPage, [{'x': oAt['x'] - 20, 'y': oAt['y']}, {'x': oAt['x'] + 20, 'y': oAt['y']}], [{'x': oAt['x'] - 130, 'y': oAt['y']}, {'x': oAt['x'] + 130, 'y': oAt['y']}])
    title(oPage, f'Mayo {YEAR}')
    expect(day(oPage, f'{YEAR}-05-15')).to_be_visible()

    # 7. Without network it goes on, and it is sent when it comes back
    oPage.wait_for_timeout(1200)
    oPhone.set_offline(True)
    tool(oPage, 'Vacaciones').tap()
    sMonday = next(f'{YEAR}-05-{i:02}' for i in range(17, 24) if date(YEAR, 5, i).weekday() == 0)
    day(oPage, sMonday).tap()
    left(oPage, str(22 - iWorked))
    expect(oPage.get_by_role('button', name='Sin red')).to_be_visible()
    iCommits = len(oGitHub.aCommits)
    oPhone.set_offline(False)
    expect(oPage.get_by_role('button', name='Sin red')).to_have_count(0)
    oPage.wait_for_timeout(600)
    assert len(oGitHub.aCommits) == iCommits + 1

    # 8. Another device, with a mouse: it draws straight on the year. Both save at once and nothing is lost
    oLaptop, oDesk = device(oBrowser, oGitHub, viewport={'width': 1440, 'height': 900}, has_touch=False, is_mobile=False)
    oDesk.goto(BASE)
    oDesk.get_by_label('Contraseña').fill('no es esta')
    oDesk.get_by_role('button', name='Entrar').click()
    expect(oDesk.get_by_text('Esa no es la contraseña')).to_be_visible()
    oDesk.get_by_label('Contraseña').fill(PASSWORD)
    oDesk.wait_for_timeout(500)
    shot(oDesk, 'login')
    oDesk.get_by_role('button', name='Entrar').click()
    next_year(oDesk)
    left(oDesk, str(22 - iWorked))
    aWeek = [next(i for i in range(7, 15) if date(YEAR, 6, i).weekday() == 0)]
    aWeek.append(aWeek[0] + 4)
    tool(oDesk, 'Vacaciones').click()
    oStart, oEnd = [middle(day(oDesk, f'{YEAR}-06-{i:02}', 'year')) for i in aWeek]
    day(oPage, sMonday).tap()  # the phone takes a day away meanwhile
    oPage.wait_for_timeout(1500)
    oGitHub.bCollide = True
    oDesk.mouse.move(**oStart)
    oDesk.mouse.down()
    oDesk.mouse.move(**oEnd, steps=8)
    oDesk.wait_for_timeout(200)
    shot(oDesk, 'desk-draw')
    oDesk.mouse.up()
    left(oDesk, str(17 - iWorked))
    oDesk.wait_for_timeout(1800)
    left(oDesk, str(18 - iWorked))
    assert '409' in oGitHub.aCommits

    # 9. A move to Valencia from the year after: this one stays as it was
    oDesk.keyboard.press('Escape')
    oDesk.get_by_role('button', name='Ajustes').click()
    oDesk.wait_for_timeout(600)
    shot(oDesk, 'desk-settings')
    oDesk.get_by_role('combobox', name='Año').click()
    oDesk.get_by_role('option', name=str(YEAR)).click()
    oDesk.get_by_role('button', name='Municipio: Madrid').click()
    oDesk.keyboard.type('valen')
    expect(oDesk.get_by_role('option')).to_have_count(1)
    shot(oDesk, 'desk-towns')
    oDesk.keyboard.press('Enter')
    expect(oDesk.get_by_role('button', name='Municipio: València')).to_be_visible()
    expect(oDesk.get_by_text('8 festivos, 1 de ellos locales')).to_be_visible()
    # Back to Madrid and again to Valencia: the holidays follow each time
    for sTyped, sName, sHolidays in (('madri', 'Madrid', '8 festivos, 2 de ellos locales'), ('valen', 'València', '8 festivos, 1 de ellos locales')):
        oDesk.get_by_role('button', name='Municipio: ').click()
        oDesk.keyboard.type(sTyped)
        expect(oDesk.get_by_role('option').first).to_contain_text(sName)
        oDesk.keyboard.press('Enter')
        expect(oDesk.get_by_role('button', name=f'Municipio: {sName}')).to_be_visible()
        expect(oDesk.get_by_text(sHolidays)).to_be_visible()
    oDesk.get_by_role('combobox', name='Año').click()
    oDesk.get_by_role('option', name=str(YEAR - 1)).click()
    expect(oDesk.get_by_role('button', name='Municipio: Madrid')).to_be_visible()

    # 10. A holiday of the company and another kind of day
    oDesk.get_by_role('button', name='Añadir fiesta').click()
    oDesk.get_by_label('Nombre', exact=True).last.fill('Nochebuena')
    oDesk.get_by_label('Día', exact=True).fill(f'{YEAR - 1}-12-24')
    oDesk.get_by_role('button', name='Añadir fiesta').click()
    oDesk.get_by_role('button', name='Añadir otro tipo').click()
    oDesk.get_by_label('Días al año de Asuntos propios').fill('2')
    oDesk.get_by_label('Días al año de Asuntos propios').press('Tab')
    oDesk.get_by_role('button', name='Cerrar', exact=True).click()
    expect(oDesk.locator('dialog.sheet')).to_have_count(0)
    expect(tool(oDesk, 'Asuntos propios')).to_contain_text('quedan 2')
    expect(day(oDesk, f'{YEAR}-12-24', 'year')).to_have_class(re.compile('is-holiday'))
    expect(day(oDesk, f'{YEAR}-01-22', 'year')).to_have_class(re.compile('is-holiday'))
    expect(day(oDesk, f'{YEAR}-05-15', 'year')).not_to_have_class(re.compile('is-holiday'))
    oDesk.wait_for_timeout(1500)
    shot(oDesk, 'desk')

    # 11. Keyboard: from day to day, across months
    oDesk.get_by_role('radio', name='Mes').click()
    oDesk.wait_for_timeout(700)
    oDesk.locator('.layer--month .is-current [tabindex="0"]').focus()
    sNow = oDesk.get_by_role('heading', level=1).inner_text()
    oDesk.keyboard.press('PageDown')
    oDesk.wait_for_timeout(600)
    assert oDesk.get_by_role('heading', level=1).inner_text() != sNow
    oDesk.keyboard.press('ArrowRight')
    oDesk.keyboard.press('Enter')
    expect(oDesk.locator('dialog.sheet')).to_have_count(1)
    oDesk.wait_for_timeout(500)
    oDesk.keyboard.press('Escape')
    expect(oDesk.locator('dialog.sheet')).to_have_count(0)

    # 12. Other countries: put on, seen, and taken away, without spending a day
    oDesk.get_by_role('radio', name='Año').click()
    next_year(oDesk)
    sLeft = oDesk.locator('.counter-words .sr-only').inner_text()
    expect(oDesk.locator('.is-current .tick')).to_have_count(0)
    oDesk.get_by_role('button', name='Festivos de otros países').click()
    oDesk.get_by_role('switch', name='India').check()
    oDesk.get_by_role('switch', name='Francia').check()
    oDesk.get_by_role('switch', name='Alemania').check()
    expect(oDesk.locator('.panel')).to_contain_text(f'3 en {YEAR}')
    expect(day(oDesk, f'{YEAR}-10-29', 'year').locator('.tick')).to_have_count(1)
    expect(day(oDesk, f'{YEAR}-05-01', 'year').locator('.tick')).to_have_count(2)
    expect(day(oDesk, f'{YEAR}-10-18', 'year').locator('.tick')).to_have_count(0)
    expect(oDesk.locator('.agenda li', has_text='Día del Trabajo')).to_contain_text('También en Francia y Alemania')
    expect(day(oDesk, f'{YEAR}-10-31', 'year').locator('.tick')).to_have_count(0)
    oDesk.get_by_role('combobox', name='Región de Alemania').click()
    oDesk.wait_for_timeout(300)
    shot(oDesk, 'abroad-region')
    oDesk.get_by_role('option', name='Hamburgo').click()
    expect(day(oDesk, f'{YEAR}-10-31', 'year').locator('.tick')).to_have_count(1)
    oDesk.get_by_role('combobox', name='Región de India').click()
    oDesk.get_by_role('option', name='Karnataka').click()
    expect(oDesk.locator('.panel')).to_contain_text('Los de su estado aún no están publicados')
    oDesk.get_by_role('button', name='Añadir país').click()
    oDesk.keyboard.type('reino')
    shot(oDesk, 'abroad-find')
    oDesk.keyboard.press('Enter')
    expect(oDesk.get_by_role('switch', name='Reino Unido')).to_be_checked()
    oDesk.wait_for_timeout(500)
    shot(oDesk, 'abroad-panel')
    oDesk.get_by_role('button', name='Quitar Reino Unido').click()
    expect(oDesk.get_by_role('switch', name='Reino Unido')).to_have_count(0)
    oDesk.mouse.click(700, 860)
    expect(oDesk.locator('.panel')).to_be_hidden()
    left(oDesk, sLeft)
    oDesk.get_by_role('button', name=f'octubre de {YEAR}').click()
    expect(oDesk.locator('.layer--month .is-current .labels')).to_contain_text('Diwali')
    oDesk.wait_for_timeout(700)
    shot(oDesk, 'abroad-month')
    day(oDesk, f'{YEAR}-10-29').click()
    oDesk.wait_for_timeout(700)
    shot(oDesk, 'abroad-day')
    expect(oDesk.get_by_text('Festivo en India: Diwali')).to_be_visible()
    oDesk.wait_for_timeout(500)
    oDesk.keyboard.press('Escape')
    oDesk.wait_for_timeout(1200)

    # 13. Remembered device: straight in. Then the forgotten password, with the code
    oDesk.reload()
    expect(oDesk.locator('.stage')).to_be_visible()
    oDesk.get_by_role('button', name='Festivos de otros países').click()
    expect(oDesk.get_by_role('switch', name='India')).to_be_checked()
    expect(oDesk.get_by_role('combobox', name='Región de Alemania: Hamburgo')).to_be_visible()
    oThird, oOther = device(oBrowser, oGitHub)
    oOther.goto(BASE)
    oOther.get_by_role('button', name='He olvidado').click()
    oOther.get_by_label('Código').fill(sCode.lower())
    oOther.get_by_label('Contraseña nueva').fill(NEW_PASSWORD)
    oOther.get_by_label('Repítela').fill(NEW_PASSWORD)
    oOther.get_by_role('button', name='Cambiar contraseña').click()
    expect(oOther.locator('.stage')).to_be_visible()

    # 14. Pages without the access file: a new device goes in all the same, and nobody is asked to start again
    oGitHub.bLate = True
    oLate = device(oBrowser, oGitHub)[1]
    oLate.goto(BASE)
    oLate.get_by_label('Contraseña').fill(NEW_PASSWORD)
    oLate.get_by_role('button', name='Entrar').click()
    expect(oLate.locator('.stage')).to_be_visible()
    oGitHub.bLimited = True
    oBlind = device(oBrowser, oGitHub)[1]
    oBlind.goto(BASE)
    expect(oBlind.get_by_role('button', name='Entrar')).to_be_visible()
    expect(oBlind.get_by_text('Primera vez')).to_have_count(0)

    # 15. Two devices asking for the first password at once: the second one cannot replace the key of the first
    oFresh = FakeGitHub()
    oFresh.bPrivate = True
    aFirst = [device(oBrowser, oFresh)[1] for _ in range(2)]
    for oEach in aFirst:
        oEach.goto(BASE)
        oEach.get_by_label('Contraseña, 12').fill(PASSWORD)
        oEach.get_by_label('Repítela').fill(PASSWORD)
        oEach.get_by_label('Token').fill('github_pat_prueba')
    aFirst[0].get_by_role('button', name='Empezar').click()
    expect(aFirst[0].locator('.access-code')).to_be_visible()
    sKept = oFresh.mFiles[f'{REPO}/contents/public/config/{AUTH}']['sha']
    aFirst[1].get_by_role('button', name='Empezar').click()
    expect(aFirst[1].get_by_role('alert')).to_contain_text('Ya habías puesto una contraseña')
    expect(aFirst[1].get_by_role('button', name='Entrar')).to_be_visible()
    assert oFresh.mFiles[f'{REPO}/contents/public/config/{AUTH}']['sha'] == sKept

    aErrors = oPage.aErrors + oDesk.aErrors + oOther.aErrors
    assert not aErrors, aErrors
    oBrowser.close()
    print('OK', len(oGitHub.aCommits), 'commits')
