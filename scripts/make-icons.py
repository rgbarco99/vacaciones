"""Icons for the home screen, drawn with Chrome from public/icons/icon.svg.

favicon.svg is the same drawing with round corners, for the tab of the browser.
"""
from pathlib import Path

from playwright.sync_api import sync_playwright

sArt = Path('public/icons/icon.svg').read_text()
# Android shows these two as they are; it cuts the maskable one, and iOS the apple one, to their own shape
ICONS = (('icon-192', 192, 23), ('icon-512', 512, 23), ('icon-maskable-512', 512, 0), ('apple-touch-icon', 180, 0))

with sync_playwright() as p:
    oBrowser = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for sName, iSize, iRound in ICONS:
        oPage = oBrowser.new_page(viewport={'width': iSize, 'height': iSize})
        oPage.set_content(f'<style>*{{margin:0;background:none}}svg{{display:block;width:{iSize}px;height:{iSize}px;border-radius:{iRound}%}}</style>{sArt}')
        oPage.screenshot(path=f'public/icons/{sName}.png', omit_background=iRound > 0)
    oBrowser.close()
