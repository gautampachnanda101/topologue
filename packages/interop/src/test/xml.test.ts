import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { escapeXml, parseXml } from '../xml.js';

describe('the XML reader', () => {
  it('reads elements, attributes, text, CDATA and namespaces', () => {
    const n = parseXml(`<?xml version="1.0"?><!-- note --><a:root xmlns:a="u" xmlns="d" id='1'><a:kid x="&lt;&amp;&#65;&#x42;">t&gt;<![CDATA[ <raw> ]]>u</a:kid><empty/></a:root>`);
    assert.equal(n.name, 'root');
    assert.equal(n.attrs.id, '1');
    assert.equal(n.attrs.xmlns, 'd');
    assert.equal(n.kids[0]!.attrs.x, '<&AB');
    assert.equal(n.kids[0]!.text, 't> <raw> u');
    assert.equal(n.kids[1]!.name, 'empty');
  });

  it('refuses a DOCTYPE or an entity, which is how an XML bomb or a file read is made', () => {
    assert.throws(() => parseXml('<!DOCTYPE a [<!ENTITY x "y">]><a>&x;</a>'), /DOCTYPE or an entity declaration/);
    assert.throws(() => parseXml('<a>&x;</a>'), /entity &x; which is not allowed/);
  });

  it('refuses a character reference that is not a character', () => {
    for (const bad of ['&#0;', '&#x110000;', '&#xD800;']) assert.throws(() => parseXml(`<a>${bad}</a>`), /invalid character reference/);
  });

  it('says what is wrong with a file that is not well formed', () => {
    assert.throws(() => parseXml('<a><b></a>'), /closes <a> where <b> is open/);
    assert.throws(() => parseXml('</a>'), /closes <a> where <#document> is open/);
    assert.throws(() => parseXml('<a><b>'), /ends while <b> is still open/);
    assert.throws(() => parseXml('<a/><b/>'), /exactly one root element/);
    assert.throws(() => parseXml(''), /exactly one root element/);
    assert.throws(() => parseXml('<a x=1/>'), /not well formed near character 1/);
  });

  it('limits how deeply elements nest', () => {
    assert.throws(() => parseXml('<a>'.repeat(200)), /nested too deeply/);
    assert.equal(parseXml('<a>'.repeat(50) + '</a>'.repeat(50)).name, 'a');
  });

  it('escapes markup and drops characters XML cannot hold', () => {
    assert.equal(escapeXml('a<b>&"c\u0000\u0007d\te'), 'a&lt;b&gt;&amp;&quot;cd\te');
  });
});
