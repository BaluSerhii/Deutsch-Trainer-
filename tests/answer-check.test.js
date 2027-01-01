const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
const checkerStart = html.indexOf('        function normalizeComparisonToken');
const checkerEnd = html.indexOf('        function toggleHint', checkerStart);
const checkerSource = html.slice(checkerStart, checkerEnd);
const loaderStart = html.indexOf('        function validateImportedItems');
const loaderEnd = html.indexOf('        function importJsonText', loaderStart);
const loaderSource = html.slice(loaderStart, loaderEnd);

assert.notEqual(checkerStart, -1, 'answer-checking functions exist in index.html');
assert.notEqual(loaderStart, -1, 'card loader exists in index.html');

const escapeHtml = value => String(value).replace(/[&<>"']/g, char => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
})[char]);
const escapeQuotes = value => value.replace(/'/g, "\\'");
const articles = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer']);
const inflectionGroups = [
    new Set(['ein', 'eine', 'einen', 'einem', 'einer', 'eines']),
    new Set(['der', 'die', 'das', 'den', 'dem', 'des']),
    new Set(['kein', 'keine', 'keinen', 'keinem', 'keiner', 'keines'])
];
const verbGroups = [
    new Set(['haben', 'habe', 'hast', 'hat', 'habt']),
    new Set(['sein', 'bin', 'bist', 'ist', 'sind', 'seid'])
];

function runCheck(answer, item, initialState = {}) {
    const feedback = {
        innerHTML: '',
        classList: { remove() {} },
        querySelector() { return { addEventListener() {} }; }
    };
    const card = { className: '' };
    const input = { value: answer };
    const elements = {
        'input-0': input,
        'feedback-0': feedback,
        'card-0': card
    };
    const document = { getElementById: id => elements[id] };
    const itemState = { text: '', status: null, attempts: 0, ...initialState };
    const checker = new Function(
        'document', 'currentTopic', 'resultsState', 'getTopicItems', 'ensureTopicItemState',
        'saveStateToStorage', 'escapeHtml', 'escapeQuotes', 'updateStats', 'renderTopicTabs',
        'ARTICLES', 'INFLECTION_FORM_GROUPS', 'VERB_FORM_GROUPS',
        `${checkerSource}; return checkSentence;`
    )(
        document, 'test', {}, () => [item], () => itemState, () => {}, escapeHtml,
        escapeQuotes, () => {}, () => {}, articles, inflectionGroups, verbGroups
    );

    checker(0);
    return { feedback: feedback.innerHTML, state: itemState, card };
}

test('primary de and each de_alt translation are accepted and list the other variant', () => {
    const item = {
        de: 'Das Zimmer hat keinen Tisch',
        de_alt: ['Im Zimmer ist kein Tisch']
    };

    for (const [answer, other] of [
        ['Das Zimmer hat keinen Tisch.', 'Im Zimmer ist kein Tisch'],
        ['Im Zimmer ist kein Tisch!', 'Das Zimmer hat keinen Tisch']
    ]) {
        const result = runCheck(answer, item);
        assert.equal(result.state.status, 'correct');
        assert.match(result.feedback, /Можно и так:/);
        assert.ok(result.feedback.includes(other));
    }
});

test('a wrong haben form is classified as conjugation, not a typo', () => {
    const result = runCheck('Das Zimmer haben keinen Tisch', {
        de: 'Das Zimmer hat keinen Tisch',
        de_alt: ['Im Zimmer ist kein Tisch']
    });

    assert.equal(result.state.status, 'wrong');
    assert.match(result.feedback, /Спряжение/);
    assert.doesNotMatch(result.feedback, /Опечатка/);
});

test('an inflected negative article is classified as gender or case', () => {
    const result = runCheck('Das Zimmer hat kein Tisch', {
        correct: 'Das Zimmer hat keinen Tisch'
    });

    assert.equal(result.state.status, 'wrong');
    assert.match(result.feedback, /Окончание: род или падеж/);
    assert.doesNotMatch(result.feedback, /Опечатка/);
});

test('a permutation of the expected tokens is reported only as word order', () => {
    const result = runCheck('Tisch keinen hat Zimmer Das', {
        correct: 'Das Zimmer hat keinen Tisch'
    });

    assert.equal(result.state.status, 'wrong');
    assert.match(result.feedback, /Порядок слов/);
    assert.doesNotMatch(result.feedback, /Лишнее слово|Пропущено слово/);
});

test('normalization accepts punctuation and case while noun case remains a separate hint', () => {
    const result = runCheck('das zimmer hat keinen tisch!', {
        correct: 'Das Zimmer hat keinen Tisch'
    });

    assert.equal(result.state.status, 'correct');
    assert.match(result.feedback, /Регистр существительного/);
    assert.equal(result.state.attempts, 1);
});

test('umlauts and ß remain significant for exact-answer matching', () => {
    const result = runCheck('Das Mass ist gross', {
        correct: 'Das Maß ist groß'
    });

    assert.notEqual(result.state.status, 'correct');
});

test('legacy cards without alignments load with de_alt intact', () => {
    const validateImportedItems = new Function(
        'sanitizeGenderMap', 'findAlignmentMatches',
        `${loaderSource}; return validateImportedItems;`
    )(() => ({}), () => []);
    const [card] = validateImportedItems([{
        ru: 'В комнате нет стола.',
        de: 'Das Zimmer hat keinen Tisch',
        de_alt: ['Im Zimmer ist kein Tisch']
    }]);

    assert.equal(card.correct, 'Das Zimmer hat keinen Tisch');
    assert.deepEqual(card.de_alt, ['Im Zimmer ist kein Tisch']);
    assert.deepEqual(card.alignments, []);
});

test('legacy cards without de_alt or alignments still load', () => {
    const validateImportedItems = new Function(
        'sanitizeGenderMap', 'findAlignmentMatches',
        `${loaderSource}; return validateImportedItems;`
    )(() => ({}), () => []);
    const [card] = validateImportedItems([{
        ru: 'В комнате нет стола.',
        correct: 'Das Zimmer hat keinen Tisch'
    }]);

    assert.equal(card.correct, 'Das Zimmer hat keinen Tisch');
    assert.deepEqual(card.de_alt, []);
    assert.deepEqual(card.alignments, []);
});

test('explicit alignments are still retained when present', () => {
    const validateImportedItems = new Function(
        'sanitizeGenderMap', 'findAlignmentMatches',
        `${loaderSource}; return validateImportedItems;`
    )(
        () => ({}),
        item => item.alignments.map(alignment => ({ alignment, start: 0, end: 5 }))
    );
    const alignment = { ru: 'В комнате', de: 'Im Zimmer' };
    const [card] = validateImportedItems([{
        ru: 'В комнате нет стола.',
        de: 'Das Zimmer hat keinen Tisch',
        alignments: [alignment]
    }]);

    assert.deepEqual(card.alignments, [alignment]);
});
