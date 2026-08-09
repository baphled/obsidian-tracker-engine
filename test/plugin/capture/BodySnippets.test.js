// @ts-check
import { describe, it, expect, beforeEach } from 'vitest';
import * as BodySnippets from '../../../src/plugin/capture/BodySnippets.js';

describe('BodySnippets registry', () => {
  describe('register / get / list / has API', () => {
    it('list() returns the pre-registered snippet names sorted', () => {
      const names = BodySnippets.list();
      expect(names).toEqual(['cannabis', 'detail', 'generic', 'observations', 'sleep']);
    });

    it('has() returns true for registered snippets and false for unknown', () => {
      expect(BodySnippets.has('cannabis')).toBe(true);
      expect(BodySnippets.has('observations')).toBe(true);
      expect(BodySnippets.has('nope')).toBe(false);
    });

    it('get() returns a function for a registered snippet', () => {
      expect(typeof BodySnippets.get('generic')).toBe('function');
    });

    it('get() throws for an unknown snippet name', () => {
      expect(() => BodySnippets.get('totally-unknown')).toThrow(/unknown snippet/);
    });

    it('register() adds a new snippet that is then retrievable', () => {
      BodySnippets.register('custom-test', () => 'custom body');
      expect(BodySnippets.has('custom-test')).toBe(true);
      expect(BodySnippets.get('custom-test')('t')).toBe('custom body');
    });

    it('register() throws for a non-function value', () => {
      expect(() => BodySnippets.register('bad', /** @type {any} */ ('not a fn'))).toThrow(/fn must be a function/);
    });

    it('register() throws for an empty name', () => {
      expect(() => BodySnippets.register('', () => 'x')).toThrow(/name must be a non-empty string/);
    });

    it('register() overwrites an existing snippet', () => {
      BodySnippets.register('overwrite-me', () => 'first');
      BodySnippets.register('overwrite-me', () => 'second');
      expect(BodySnippets.get('overwrite-me')('t')).toBe('second');
    });
  });

  describe('pre-registered snippet output', () => {
    it('observations produces a heading, renderView block and Observations section', () => {
      const out = BodySnippets.get('observations')('My Title');
      expect(out).toContain('# My Title');
      expect(out).toContain('renderView(dv)');
      expect(out).toContain('## 📝 Observations');
      expect(out).toContain('renderObservationButton');
    });

    it('sleep produces the safety-signals callout', () => {
      const out = BodySnippets.get('sleep')('Sleep Title');
      expect(out).toContain('# Sleep Title');
      expect(out).toContain('renderView(dv)');
      expect(out).toContain('> [!warning]- 🚨 Safety signals');
      expect(out).toContain('Reduced need for sleep');
    });

    it('cannabis produces the edit-raw callout', () => {
      const out = BodySnippets.get('cannabis')('Cannabis Title');
      expect(out).toContain('# Cannabis Title');
      expect(out).toContain('renderView(dv)');
      expect(out).toContain('> [!example]- 🔧 Edit raw');
      expect(out).toContain('Metadata Menu');
    });

    it('detail produces a configurable detail heading and text', () => {
      const out = BodySnippets.get('detail')('Detail Title', {
        detailHeading: '✨ Notes',
        detailText: 'some body text',
      });
      expect(out).toContain('# Detail Title');
      expect(out).toContain('renderView(dv)');
      expect(out).toContain('## ✨ Notes');
      expect(out).toContain('some body text');
    });

    it('detail uses default heading/text when opts omitted', () => {
      const out = BodySnippets.get('detail')('Detail Title');
      expect(out).toContain('## 📝 Detail');
      expect(out).toContain('Free-write');
    });

    it('generic produces the composable-renderer block', () => {
      const out = BodySnippets.get('generic')('Generic Title');
      expect(out).toContain('# Generic Title');
      expect(out).toContain('TrackerEngine');
      expect(out).toContain("plugins['tracker-engine']");
    });
  });
});
