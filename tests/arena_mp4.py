"""Optional MP4 round trip. Requires Playwright, WebKit or Chrome, FFmpeg and ffprobe."""
import argparse
import json
import subprocess
import tempfile
from pathlib import Path
from labs import DOCS, Handler, ThreadingHTTPServer, partial, sync_playwright, threading


def verify(path):
    info = subprocess.check_output([
        'ffprobe', '-v', 'error', '-show_streams', '-of', 'json', str(path)
    ])
    streams = {s['codec_type']: s for s in json.loads(info)['streams']}
    video, audio = streams['video'], streams['audio']
    assert video['codec_name'] == 'h264' and (video['width'], video['height']) == (1280, 720)
    assert video['avg_frame_rate'] == '30/1' and int(video['nb_frames']) == 220
    assert audio['codec_name'] == 'aac' and int(audio['sample_rate']) == 48000
    assert abs(float(video['duration']) - float(audio['duration'])) < 1 / 30
    # Some broken ES descriptors still produce a playable video preview.
    # Check that a separate decoder can hear the event at the four-second mark.
    pcm = subprocess.check_output([
        'ffmpeg', '-xerror', '-v', 'error', '-i', str(path), '-ss', '4', '-t', '0.25',
        '-ac', '1', '-ar', '16000', '-f', 'u8', 'pipe:1'
    ])
    assert max(pcm) - min(pcm) > 20


def run(engine):
    server = ThreadingHTTPServer(('127.0.0.1', 0), partial(Handler, directory=str(DOCS)))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    try:
        with sync_playwright() as pw, tempfile.TemporaryDirectory() as folder:
            browser = pw.webkit.launch() if engine == 'webkit' else pw.chromium.launch(channel='chrome')
            page = browser.new_page(viewport={'width': 1366, 'height': 820})
            page.goto(f'http://127.0.0.1:{server.server_port}/sword-control/?lang=pl&arcade=1&free=0&enemy=axe&guard=1')
            page.wait_for_function('window.__GDC__ && !__GDC__.isLoading() && __GDC__.getState()?.ready')
            page.evaluate('__GDC__.setPaused(true)')
            page.mouse.click(1000, 230)
            assert page.evaluate('__GDC__.getState().ready')
            page.locator('[data-do=start]').click()
            for steps in (100, 100, 40):
                page.mouse.click(1000, 230)
                page.evaluate('n => {for (let i=0; i<n; i++) __GDC__.step(1/120)}', steps)
            page.evaluate('__GDC__.renderNow()')
            assert page.evaluate('__GDC__.getState().reason') == 'head'
            for _ in range(6):
                page.keyboard.press('Space')
                page.evaluate('() => {for(let i=0;i<36;i++)__GDC__.step(1/120)}')
            page.evaluate('__GDC__.renderNow()')
            assert page.evaluate('__GDC__.getState().finishAt') == 240
            # The next round's lineup must not change the recorded finish.
            page.locator('.foes [data-step="1"]').click()
            assert page.evaluate('__GDC__.getState().gear.opponents') == 2
            page.locator('[data-do=mp4]').click()
            page.locator('dialog progress').wait_for(state='hidden', timeout=180000)
            assert page.locator('dialog a').is_visible(), page.locator('dialog').inner_text()
            with page.expect_download() as download:
                page.locator('dialog a').click()
            path = Path(folder) / 'finish.mp4'
            download.value.save_as(path)
            verify(path)
            page.locator('dialog button').click()
            page.locator('dialog').wait_for(state='detached')
            assert page.evaluate('__GDC__.getState().finishAt') == 240
            browser.close()
    finally:
        server.shutdown()
        server.server_close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('--browser', choices=['webkit', 'chrome'], default='webkit')
    run(parser.parse_args().browser)
