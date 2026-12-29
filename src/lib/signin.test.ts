import { describe, expect, it } from 'vitest';
import { returnError } from './account';

describe('coming back from Apple or Google', () => {
  it('says nothing when all went well', () => {
    expect(returnError('https://nutivili.com/')).toBeNull();
    expect(returnError('https://nutivili.com/food?tab=recent#access_token=abc')).toBeNull();
  });
  it('explains a cancelled sign-in, an old link and anything else in plain words', () => {
    expect(returnError('https://nutivili.com/?error=access_denied&error_description=user+cancelled')).toMatch(/cancelled/);
    expect(returnError('https://nutivili.com/#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired')).toMatch(/expired/);
    expect(returnError('https://nutivili.com/?error=server_error&error_description=Unable+to+exchange+external+code')).toMatch(/didn’t finish/);
  });
});
