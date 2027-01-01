import { describe, expect, it } from 'vitest';
import { screenFor, signInReturn, serverAddress, SITE } from './web';

describe('addresses the phone app is asked to open', () => {
  it('opens our own links, and the screen a tapped reminder leads to', () => {
    expect(screenFor(`${SITE}/post/12?x=1`)).toBe('/post/12?x=1');
    expect(screenFor('com.nutivili.app://go?to=/add?meal%3Dlunch%26x%3D1')).toBe('/add?meal=lunch&x=1');
  });
  it('never leaves the app or opens a server address', () => {
    for (const bad of ['com.nutivili.app://go?to=https://evil.example', 'com.nutivili.app://go?to=//evil.example', 'com.nutivili.app://go?to=/%5Cevil.example', 'com.nutivili.app://go?to=javascript:alert(1)', 'com.nutivili.app://go', 'com.nutivili.app://signin?code=1', 'https://evil.example/post/1', `${SITE}/api/account`, 'nonsense']) expect(screenFor(bad), bad).toBeNull();
  });
  it('reads the sign-in answer, and only that', () => {
    expect(signInReturn('com.nutivili.app://signin?code=abc')).toEqual({ code: 'abc' });
    expect(signInReturn('com.nutivili.app://signin?error=access_denied')?.error).toBeTruthy();
    expect(signInReturn('com.nutivili.app://go?to=/add&code=abc')).toBeNull();
  });
  it('sends only server requests to the server', () => { expect(serverAddress('/api/foods?q=a', 'https://localhost')).toBe(`${SITE}/api/foods?q=a`); expect(serverAddress('/data/foods.json', 'https://localhost')).toBe('/data/foods.json'); });
});
