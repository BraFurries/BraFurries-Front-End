import { parseImportFile, IMPORT_MAX_BYTES } from './recruitment-import';

describe('parseImportFile', () => {
  const valid = {
    schema: 'brafurries.recruitment.process', version: 1,
    process: { title: ' Seleção ', description: 'Texto' },
    eligibility: { requiredRoles: ['Staff'], networkRequirements: [{ networkType: 'DISCORD', networkName: 'Oficial', minDays: 3 }] },
    termsText: 'Termos',
    stages: [
      { internalName: 'Inscrição', publicName: 'Inscrição', stageType: 'APPLICATION' },
      { internalName: 'Prova', publicName: 'Prova', stageType: 'AUTO_EVALUATION' }
    ]
  };
  const parse = (value: unknown) => { const text = JSON.stringify(value); return parseImportFile(text, text.length); };

  it('summarises a valid file and keeps the original document untouched', () => {
    const result = parse(valid);
    expect(result.ok).toBeTrue();
    if (!result.ok) return;
    expect(result.summary.title).toBe('Seleção');
    expect(result.summary.stages.map(s => s.type)).toEqual(['APPLICATION', 'AUTO_EVALUATION']);
    expect(result.summary.roles).toEqual(['Staff']);
    expect(result.summary.networks).toEqual(['Oficial']);
    expect(result.summary.hasTerms).toBeTrue();
    expect((result.document['process'] as {title: string}).title).toBe(' Seleção ');
  });

  it('rejects anything that is not a BraFurries process file', () => {
    expect(parseImportFile('não é json', 10)).toEqual({ ok: false, error: 'O arquivo não é um JSON válido.' });
    expect(parse([1, 2]).ok).toBeFalse();
    expect(parse({ ...valid, schema: 'outro' }).ok).toBeFalse();
    expect(parse({ ...valid, version: 2 }).ok).toBeFalse();
  });

  it('requires a title and well-formed stages and names the broken stage', () => {
    expect(parse({ ...valid, process: { title: '  ' } }).ok).toBeFalse();
    expect(parse({ ...valid, stages: [] }).ok).toBeFalse();
    const bad = parse({ ...valid, stages: [valid.stages[0], { internalName: 'X', publicName: 'X', stageType: 'INVENTADO' }] });
    expect(bad.ok).toBeFalse();
    if (!bad.ok) expect(bad.error).toContain('Etapa 2');
  });

  it('rejects oversized files and too many stages before parsing further', () => {
    expect(parseImportFile('{}', IMPORT_MAX_BYTES + 1).ok).toBeFalse();
    const many = Array.from({ length: 31 }, () => valid.stages[0]);
    expect(parse({ ...valid, stages: many }).ok).toBeFalse();
  });
});
