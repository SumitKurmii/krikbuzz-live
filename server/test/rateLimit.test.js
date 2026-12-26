import {test} from 'node:test';
import assert from 'node:assert/strict';
import {clientKey, makeLimiter} from '../src/rateLimit.js';

test('only loopback proxy may supply the last forwarded address; IPv6 /64 and mapped IPv4 normalize',()=>{
    const request=(remoteAddress,forwarded)=>({socket:{remoteAddress},headers:{'x-forwarded-for':forwarded}});
    assert.equal(clientKey(request('203.0.113.5','198.51.100.1')),'203.0.113.5');
    assert.equal(clientKey(request('127.0.0.1','198.51.100.99, 203.0.113.5')),'203.0.113.5');
    assert.equal(clientKey(request('::ffff:127.0.0.1','198.51.100.99, ::ffff:203.0.113.5')),'203.0.113.5');
    assert.equal(clientKey(request('127.0.0.1','203.0.113.5, invalid')),'127.0.0.1');
    assert.equal(clientKey(request('2001:db8:0:1::2')),clientKey(request('2001:db8:0000:0001:ffff::5')));
    assert.equal(clientKey(request('127.0.0.1','fe80::1%eth0')),'127.0.0.1');
});

test('key and global counters fail closed when full, and expired entries recover',()=>{
    let t=0;
    const allow=makeLimiter({perKey:2,global:3,maxKeys:2,now:()=>t,windowMs:10});
    assert.equal(allow('a'),true);
    assert.equal(allow('a'),true);
    assert.equal(allow('a'),false);
    assert.equal(allow('b'),true);
    assert.equal(allow('c'),false);
    t=10;
    assert.equal(allow('c'),true);
    assert.equal(allow('d'),true);
    assert.equal(allow('e'),false);
    t=20;
    assert.equal(allow('e'),true);
});
