import assert from 'node:assert/strict';
import test from 'node:test';
import { batchLabel } from '../src/constants/batch-labels.ts';

test('operating batch subject, stage, analysis and error codes are readable in Korean', () => {
  assert.equal(batchLabel('LIFE_SCIENCE'), '생명과학');
  assert.equal(batchLabel('SUBJECT_ANALYSIS_PDF_STARTED'), '과목 PDF 분석 시작');
  assert.equal(batchLabel('SUBJECT_ANALYSIS_UNIT_SETTLED'), '문항 분석 처리 완료');
  assert.equal(batchLabel('VERIFIED'), '검증 완료');
  assert.equal(batchLabel('PDF_QUESTION_BOUNDARY_AMBIGUOUS'), 'PDF 문항 경계 확인 필요');
});

test('missing and new batch codes never imply success or leak English into visible labels', () => {
  assert.equal(batchLabel(null), '확인되지 않음');
  assert.equal(batchLabel('  '), '확인되지 않음');
  assert.equal(batchLabel('UNKNOWN_NEW_STAGE'), '상태 확인 필요');
  assert.equal(batchLabel('분석 중'), '분석 중');
  assert.equal(batchLabel(' deferred '), '보류');
});
