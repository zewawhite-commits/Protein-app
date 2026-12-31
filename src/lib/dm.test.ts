import { describe, expect, it } from 'vitest';
import { checkFile, linkParts } from './dm';

const MB = 1024 * 1024;
describe('messages', () => {
  it('turns only web addresses into links, without the full stop after them', () => {
    expect(linkParts('See https://example.com/a?b=1. Or www.test.org!')).toEqual([{ text: 'See ' }, { text: 'https://example.com/a?b=1', href: 'https://example.com/a?b=1' }, { text: '. Or ' }, { text: 'www.test.org', href: 'https://www.test.org/' }, { text: '!' }]);
    for (const t of ['javascript:alert(1)', 'data:text/html,x', 'just words', 'https://']) expect(linkParts(t).some((x) => x.href)).toBe(false);
  });
  it('accepts photos, videos, voice and documents, and says plainly why others can’t be sent', () => {
    for (const type of ['image/jpeg', 'video/mp4', 'audio/webm;codecs=opus', 'application/pdf', 'text/csv']) expect(checkFile({ type, size: MB })).toBeNull();
    expect(checkFile({ type: 'application/x-msdownload', size: 10 })).toMatch(/can’t be sent/);
    expect(checkFile({ type: 'image/svg+xml', size: 10 })).toMatch(/can’t be sent/);
    expect(checkFile({ type: 'video/mp4', size: 51 * MB })).toMatch(/over 50 MB/);
    expect(checkFile({ type: 'image/png', size: 0 })).toMatch(/empty/);
    expect(checkFile({ type: 'video/mp4', size: 20 * MB }, false)).toMatch(/over 15 MB/);
  });
});
