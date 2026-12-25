export interface YearlyQuestion {
  en: string
  ko: string
}

export const YEARLY_QUESTION_SET: { en: string; ko: string; questions: YearlyQuestion[] }[] = [
  {
    en: 'The year',
    ko: '올해',
    questions: [
      { en: 'What is one word for this year?', ko: '올해를 한 단어로 말한다면?' },
      { en: 'Which ordinary day would you live again, exactly as it was?', ko: '그대로 다시 살아보고 싶은 평범한 하루는?' },
      { en: 'What took a lot of your time that you barely remember now?', ko: '시간을 많이 썼는데 지금은 거의 기억나지 않는 일은?' },
      { en: 'What mattered much less than you feared?', ko: '걱정했던 것보다 별일 아니었던 것은?' },
    ],
  },
  {
    en: 'Yourself',
    ko: '나',
    questions: [
      { en: 'What do you believe now that you didn’t a year ago?', ko: '1년 전에는 믿지 않았지만 지금은 믿는 것은?' },
      { en: 'When did you feel most like yourself?', ko: '가장 나답다고 느낀 순간은 언제였어?' },
      { en: 'What did you keep saying was fine when it wasn’t?', ko: '괜찮지 않은데 괜찮다고 했던 것은?' },
      { en: 'What would last January’s you be surprised by?', ko: '올해 1월의 내가 지금의 나를 보면 무엇에 놀랄까?' },
    ],
  },
  {
    en: 'People',
    ko: '사람',
    questions: [
      { en: 'Who did you grow closer to, and who did you drift from?', ko: '누구와 가까워졌고, 누구와 멀어졌어?' },
      { en: 'Who showed up for you, and have you told them?', ko: '곁에 있어준 사람은 누구고, 고맙다고 말했어?' },
      { en: 'What did you leave unsaid that you still think about?', ko: '하지 못해서 아직도 생각나는 말은?' },
      { en: 'What was it like to be loved by you this year?', ko: '올해 나에게 사랑받는다는 건 어떤 느낌이었을까?' },
    ],
  },
  {
    en: 'Letting go',
    ko: '내려놓기',
    questions: [
      { en: 'What are you still carrying that you could put down?', ko: '이제 내려놓아도 되는데 아직 들고 있는 것은?' },
      { en: 'What ended this year, and what did it leave behind?', ko: '올해 끝난 것은 무엇이고, 무엇을 남겼어?' },
      { en: 'What are you ready to forgive yourself for?', ko: '이제 나 자신을 용서해 줄 수 있는 일은?' },
    ],
  },
  {
    en: 'Ahead',
    ko: '앞으로',
    questions: [
      { en: 'What does a good, ordinary Tuesday look like now?', ko: '지금의 나에게 평범하지만 좋은 화요일은 어떤 모습이야?' },
      { en: 'What do you want more of, and what would you give up for it?', ko: '더 갖고 싶은 것은? 그걸 위해 무엇을 포기할 수 있어?' },
      { en: 'What do you want but find hard to admit?', ko: '원하지만 솔직하게 인정하기 어려운 것은?' },
      { en: 'What should next year’s you remember about tonight?', ko: '내년의 내가 오늘 밤에 대해 기억했으면 하는 것은?' },
    ],
  },
]
