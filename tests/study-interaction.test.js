import { describe, expect, test } from 'vitest'
import { canSkipQuestion, choiceShortcutIndex, speechPolicy, spellingEnterAction, testGrade } from '../src/algorithms/study-interaction.js'

describe('study keyboard interactions', () => {
  test('only unanswered questions with a following question can be requeued', () => {
    const question = { index: 0, count: 2, submitting: false, feedback: null }
    expect(canSkipQuestion(question)).toBe(true)
    expect(canSkipQuestion({ ...question, submitting: true })).toBe(false)
    expect(canSkipQuestion({ ...question, feedback: { recorded: true } })).toBe(false)
    expect(canSkipQuestion({ ...question, index: 1 })).toBe(false)
  })

  test('submits a non-empty spelling answer on the first Enter', () => {
    expect(spellingEnterAction({ hasAnswer: true, hasFeedback: false, feedbackRecorded: false, submitting: false })).toBe('submit')
  })

  test('advances after the spelling result has been recorded', () => {
    expect(spellingEnterAction({ hasAnswer: true, hasFeedback: true, feedbackRecorded: true, submitting: false })).toBe('next')
  })

  test('waits for empty answers and in-flight persistence', () => {
    expect(spellingEnterAction({ hasAnswer: false, hasFeedback: false, feedbackRecorded: false, submitting: false })).toBe('wait')
    expect(spellingEnterAction({ hasAnswer: true, hasFeedback: true, feedbackRecorded: false, submitting: true })).toBe('wait')
  })

  test('maps both letters and digits to choice indices', () => {
    expect(choiceShortcutIndex('A')).toBe(0)
    expect(choiceShortcutIndex('d')).toBe(3)
    expect(choiceShortcutIndex('1')).toBe(0)
    expect(choiceShortcutIndex('4')).toBe(3)
    expect(choiceShortcutIndex('Enter')).toBe(-1)
  })
})

describe('test session grading', () => {
  test('grades by accuracy percentage', () => {
    expect(testGrade(18, 20)).toEqual({ percent: 90, grade: 'A', label: '优秀' })
    expect(testGrade(14, 20)).toEqual({ percent: 70, grade: 'B', label: '良好' })
    expect(testGrade(10, 20)).toEqual({ percent: 50, grade: 'C', label: '继续加油' })
  })

  test('handles empty and clamped sessions', () => {
    expect(testGrade(0, 0)).toEqual({ percent: 0, grade: 'C', label: '继续加油' })
    expect(testGrade(25, 20)).toEqual({ percent: 100, grade: 'A', label: '优秀' })
  })
})

describe('study speech policy', () => {
  test('keeps the word silent while spelling hides it', () => {
    expect(speechPolicy({ mode: 'spelling', phase: 'question', autoPronounce: true, speakOnReveal: true }))
      .toEqual({ auto: false, manual: false })
  })

  test('allows manual replay wherever the word is visible', () => {
    expect(speechPolicy({ mode: 'flashcard', phase: 'question', autoPronounce: false, speakOnReveal: true }).manual).toBe(true)
    expect(speechPolicy({ mode: 'choice', phase: 'question', autoPronounce: false, speakOnReveal: true }).manual).toBe(true)
    expect(speechPolicy({ mode: 'spelling', phase: 'revealed', autoPronounce: false, speakOnReveal: true }).manual).toBe(true)
  })

  test('auto-plays at question start only with auto pronounce', () => {
    expect(speechPolicy({ mode: 'flashcard', phase: 'question', autoPronounce: true, speakOnReveal: false }).auto).toBe(true)
    expect(speechPolicy({ mode: 'flashcard', phase: 'question', autoPronounce: false, speakOnReveal: false }).auto).toBe(false)
  })

  test('auto-plays again when the answer is revealed', () => {
    expect(speechPolicy({ mode: 'flashcard', phase: 'revealed', autoPronounce: false, speakOnReveal: true }).auto).toBe(true)
    expect(speechPolicy({ mode: 'spelling', phase: 'revealed', autoPronounce: false, speakOnReveal: true }).auto).toBe(true)
    expect(speechPolicy({ mode: 'choice', phase: 'revealed', autoPronounce: true, speakOnReveal: false }).auto).toBe(false)
  })
})
