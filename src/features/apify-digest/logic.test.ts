import { describe, expect, it } from 'vitest';
import {
  APIFY_LANGUAGE, buildActorInput, buildBusinessTopicInput, dedupeKey, isTerminal, nextRunState,
  normalizeUrl, parseRunCost, partitionDuplicates, runRequestSchema, assertEnvironment,
} from './logic';

describe('Digest Apify logic', () => {
  it('requires explicit cost confirmation and QA-only environment', () => {
    const base = { queryId:'550e8400-e29b-41d4-a716-446655440000', maxItems:10, confirmCharges:true };
    expect(runRequestSchema.safeParse({...base,environment:'qa'}).success).toBe(true);
    expect(runRequestSchema.safeParse({...base,environment:'production'}).success).toBe(false);
    expect(runRequestSchema.safeParse({...base,environment:'qa',confirmCharges:false}).success).toBe(false);
    expect(runRequestSchema.safeParse({...base,environment:'qa',maxItems:21}).success).toBe(false);
  });

  it('maps Indonesia language/region and disables paid add-ons', () => {
    const input=buildActorInput('IHSG OR Rupiah',{maxItems:10,openEndedDateRange:false});
    expect(input['language']).toBe(APIFY_LANGUAGE);
    expect(input['language']).toBe('ID:id');
    expect(input['maxItems']).toBe(10);
    expect(input['fetchArticleDetails']).toBe(false);
    expect(input['fetchArticlePage']).toBe(false);
    expect(input).not.toHaveProperty('country');
    expect(input).not.toHaveProperty('openEndedDateRange');
  });

  it('uses the official Google News BUSINESS topic without a keyword query', () => {
    const input=buildBusinessTopicInput({maxItems:20,dateFrom:'2026-12-01',dateTo:'2026-12-06'});
    expect(input['query']).toBe('');
    expect(input['topics']).toEqual(['BUSINESS']);
    expect(input['language']).toBe('ID:id');
    expect(input['maxItems']).toBe(20);
    expect(input['fetchArticleDetails']).toBe(false);
    expect(input['fetchArticlePage']).toBe(false);
    expect(input['dateFrom']).toBe('2026-12-01');
    expect(input['dateTo']).toBe('2026-12-06');
    expect(input).not.toHaveProperty('country');
  });

  it('maps supported open-ended range as a duration string, not a boolean', () => {
    const input=buildActorInput('IHSG',{maxItems:5,openEndedDateRange:true,dateFrom:'2026-01-01'});
    expect(input['openEndedDateRange']).toBe('7d');
    expect(input).not.toHaveProperty('dateFrom');
  });

  it('normalizes tracking params, fragments and host casing', () => {
    expect(normalizeUrl('http://WWW.Example.com/news?id=2&utm_source=x#top')).toBe('https://example.com/news?id=2');
    expect(normalizeUrl('javascript:alert(1)')).toBeNull();
  });

  it('deduplicates by guid first and canonical URL otherwise', () => {
    expect(dedupeKey({guid:'abc',link:'https://example.com/a'})).toBe('guid:abc');
    expect(dedupeKey({loadedUrl:'https://www.example.com/a?utm_campaign=z'})).toBe('url:https://example.com/a');
  });

  it('partitions existing and within-batch duplicates', () => {
    const result=partitionDuplicates([{dedupe_key:'a'},{dedupe_key:'b'},{dedupe_key:'b'}],new Set(['a']));
    expect(result.fresh).toEqual([{dedupe_key:'b'}]);
    expect(result.duplicates).toHaveLength(2);
  });

  it('parses only reported actual run cost', () => {
    expect(parseRunCost({usageTotalUsd:0.027})).toBe(0.027);
    expect(parseRunCost({usageTotalUsd:'0.05'})).toBe(0.05);
    expect(parseRunCost({stats:{computeUnits:2}})).toBeNull();
  });

  it('prevents QA and Production rows from mixing', () => {
    expect(assertEnvironment([{environment:'qa'}],'qa')).toHaveLength(1);
    expect(()=>assertEnvironment([{environment:'production'}],'qa')).toThrow();
  });

  it('does not move terminal run states backwards', () => {
    expect(isTerminal('SUCCEEDED')).toBe(true);
    expect(nextRunState('SUCCEEDED','RUNNING')).toBe('SUCCEEDED');
    expect(nextRunState('RUNNING','SUCCEEDED')).toBe('SUCCEEDED');
  });
});
