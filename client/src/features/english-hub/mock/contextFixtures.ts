import type { ContextStudy, Quiz } from '../types';

/** Macbeth context, from the Context references (#926). Images are admin uploads, so empty here. */
export const mockContext: ContextStudy = {
  intro: 'The key historical, political and cultural ideas that shaped Macbeth.',
  topics: [
    {
      key: 'king-james',
      title: 'King James I',
      icon: 'crown',
      summary:
        'Became king in 1603 and was a patron of Shakespeare. He had a strong interest in witchcraft, order and legitimate kingship.',
      inMacbeth: 'Explores kingship, loyalty and the threat of murder (regicide).',
      imageUrl: '',
      historical: {
        title: 'King James I',
        text: 'Became king of England in 1603. He was a patron of Shakespeare and had a strong interest in witchcraft, order and legitimate kingship.',
        imageUrl: '',
      },
      inside: {
        title: 'Kingly Ambition',
        text: 'The play explores the consequences of seeking the throne and challenges to legitimate kingship.',
        imageUrl: '',
      },
      evidence: { quote: 'Stars, hide your fires; Let not light see my black and deep desires.', ref: 'Act 1, Scene 4' },
      connection:
        'Shakespeare’s exploration of ambition and kingship would have interested James I, who valued order, loyalty and a stable succession.',
      whyItMatters: [
        'Explains the focus on legitimate kingship.',
        'Shows the danger of ambition and rebellion.',
        'Reflects ideas that James I supported.',
      ],
      takeaway:
        'The play’s treatment of kingship, loyalty and ambition would have appealed to James I, who valued political stability and a strong monarchy.',
    },
    {
      key: 'witchcraft',
      title: 'Witchcraft & Superstition',
      icon: 'witch',
      summary:
        'Witchcraft was widely feared in Jacobean England, and James I wrote a book called Daemonologie (1597) on the subject.',
      inMacbeth: 'The witches’ prophecies create mystery, temptation and fear.',
      imageUrl: '',
      historical: {
        title: 'Fear of Witches',
        text: 'Witches were believed to work with the devil to harm people and kings. Hundreds were tried and executed, and James I took a personal interest in witch trials.',
        imageUrl: '',
      },
      inside: {
        title: 'The Weird Sisters',
        text: 'The witches open the play, speak in riddles and plant the idea of kingship in Macbeth’s mind.',
        imageUrl: '',
      },
      evidence: { quote: 'Fair is foul, and foul is fair.', ref: 'Act 1, Scene 1' },
      connection:
        'A Jacobean audience would see the witches as genuinely dangerous agents of evil, making Macbeth’s willingness to trust them deeply alarming.',
      whyItMatters: [
        'Makes the witches frightening, not just strange.',
        'Raises the question of fate versus free will.',
        'Shows Macbeth choosing to listen to evil.',
      ],
      takeaway: 'The witches tap into real Jacobean fears, so Macbeth’s trust in them marks him as morally lost from the start.',
    },
    {
      key: 'divine-right',
      title: 'The Divine Right of Kings',
      icon: 'scales',
      summary:
        'The belief that a king’s authority comes from God, and that killing a king is a serious crime against the natural and moral order.',
      inMacbeth: 'Duncan’s murder is a violation of both political and sacred order.',
      imageUrl: '',
      historical: {
        title: 'Chosen by God',
        text: 'Kings were believed to be appointed by God. Rebelling against or killing a king was therefore a sin as well as a crime.',
        imageUrl: '',
      },
      inside: {
        title: 'Regicide',
        text: 'Macbeth murders Duncan, God’s chosen king, and the world of the play falls into chaos.',
        imageUrl: '',
      },
      evidence: { quote: 'Most sacrilegious murder hath broke ope The Lord’s anointed temple.', ref: 'Act 2, Scene 3' },
      connection:
        'Macduff’s language presents Duncan as sacred, so the murder becomes an attack on God as well as on the king.',
      whyItMatters: [
        'Explains why the murder is so shocking.',
        'Links Macbeth’s guilt to sin, not just crime.',
        'Justifies Macbeth’s eventual punishment.',
      ],
      takeaway: 'Under the Divine Right of Kings, Duncan’s murder is the worst possible crime, which is why order can only return when Macbeth dies.',
    },
    {
      key: 'gunpowder-plot',
      title: 'The Gunpowder Plot',
      icon: 'barrel',
      summary:
        'A failed plot in 1605 to kill James I and blow up Parliament, which made the government highly suspicious of treason and betrayal.',
      inMacbeth: 'Heightens the focus on treason, secrecy and the danger of rebellion.',
      imageUrl: '',
      historical: {
        title: 'Treason in 1605',
        text: 'Catholic plotters hid gunpowder beneath Parliament. The plot was discovered, and the conspirators were executed as traitors.',
        imageUrl: '',
      },
      inside: {
        title: 'Hidden Treachery',
        text: 'Macbeth and Lady Macbeth hide their plans behind loyal words, just as the plotters did.',
        imageUrl: '',
      },
      evidence: { quote: 'Look like th’ innocent flower, But be the serpent under’t.', ref: 'Act 1, Scene 5' },
      connection:
        'The serpent image echoes a medal made after the Gunpowder Plot, linking the Macbeths’ deceit to real treason.',
      whyItMatters: [
        'Makes treason feel immediate to the audience.',
        'Explains the focus on deception and disguise.',
        'Shows the punishment traitors deserve.',
      ],
      takeaway: 'Written soon after the Gunpowder Plot, the play warns how dangerous hidden treason can be.',
    },
    {
      key: 'natural-order',
      title: 'Natural Order & Society',
      icon: 'leaf',
      summary:
        'A strong belief in a fixed hierarchy: when the natural order is broken, it leads to chaos in the world, society and even nature.',
      inMacbeth: 'The murder of Duncan leads to disorder, violence and a troubled Scotland.',
      imageUrl: '',
      historical: {
        title: 'The Great Chain of Being',
        text: 'Everything had its place, from God to kings to animals. Breaking the chain was thought to throw the whole world into disorder.',
        imageUrl: '',
      },
      inside: {
        title: 'Nature Turned Upside Down',
        text: 'After the murder, day becomes night and Duncan’s horses eat each other.',
        imageUrl: '',
      },
      evidence: { quote: 'By th’ clock ’tis day, And yet dark night strangles the travelling lamp.', ref: 'Act 2, Scene 4' },
      connection: 'Unnatural events show that killing the king has broken the order of the universe itself.',
      whyItMatters: [
        'Explains the strange events in nature.',
        'Shows the scale of Macbeth’s crime.',
        'Prepares for order being restored by Malcolm.',
      ],
      takeaway: 'Macbeth breaks the natural order, so nature itself rebels until the rightful king returns.',
    },
    {
      key: 'theatre',
      title: 'Shakespeare’s Theatre',
      icon: 'theatre',
      summary:
        'Plays were performed at the Globe in front of mixed audiences, using dramatic effects, language and the supernatural to create excitement.',
      inMacbeth: 'Written to engage, entertain and also reinforce key political ideas.',
      imageUrl: '',
      historical: {
        title: 'The Globe',
        text: 'Audiences ranged from groundlings to nobles. Plays were performed in daylight with little scenery, so language created the atmosphere.',
        imageUrl: '',
      },
      inside: {
        title: 'Darkness on Stage',
        text: 'Repeated images of night and darkness build a frightening atmosphere without any lighting effects.',
        imageUrl: '',
      },
      evidence: { quote: 'Come, thick night, And pall thee in the dunnest smoke of hell.', ref: 'Act 1, Scene 5' },
      connection: 'Shakespeare uses language to create darkness the stage could not show, gripping a daylight audience.',
      whyItMatters: [
        'Explains the vivid imagery of darkness.',
        'Shows why the supernatural is so dramatic.',
        'Reminds us the play was written to be performed.',
      ],
      takeaway: 'Macbeth was written to thrill a live audience while carrying a clear political message.',
    },
  ],
  exam: {
    stronger: [
      {
        basic: 'People believed in witches when Shakespeare wrote Macbeth.',
        stronger:
          'Shakespeare’s presentation of the witches may have unsettled Jacobean audiences, who were aware of contemporary beliefs about witchcraft, making their influence on Macbeth particularly threatening.',
      },
      {
        basic: 'King James believed in the Divine Right of Kings.',
        stronger:
          'Macduff’s description of Duncan as the “Lord’s anointed” reflects the belief that kingship carried divine authority, making Macbeth’s murder a serious violation of both political and sacred order.',
      },
    ],
    builder: {
      moments: [
        { key: 'duncan', label: 'Macbeth murders Duncan' },
        { key: 'witches', label: 'The witches’ prophecy' },
        { key: 'deceit', label: 'Lady Macbeth hides the plan' },
      ],
      contexts: [
        { key: 'divine-right', label: 'The Divine Right of Kings' },
        { key: 'witchcraft', label: 'Fear of witchcraft' },
        { key: 'gunpowder-plot', label: 'The Gunpowder Plot' },
      ],
      links: [
        { key: 'order', label: 'It threatens both political and sacred order' },
        { key: 'fear', label: 'It would frighten a Jacobean audience' },
        { key: 'warning', label: 'It warns against treason' },
      ],
      points: [
        {
          moment: 'duncan',
          context: 'divine-right',
          link: 'order',
          text: 'Macbeth’s murder of Duncan can be seen as a violation of the Divine Right of Kings, a belief that the monarch’s authority came from God, which would have shocked Jacobean audiences.',
        },
        {
          moment: 'duncan',
          context: 'gunpowder-plot',
          link: 'warning',
          text: 'Coming so soon after the Gunpowder Plot, Duncan’s murder would have reminded audiences of real treason, presenting regicide as a crime that must be punished.',
        },
        {
          moment: 'witches',
          context: 'witchcraft',
          link: 'fear',
          text: 'For a Jacobean audience who feared witchcraft, the witches’ prophecy would be genuinely threatening, suggesting Macbeth is being drawn towards damnation.',
        },
        {
          moment: 'deceit',
          context: 'gunpowder-plot',
          link: 'warning',
          text: 'Lady Macbeth’s instruction to “look like th’ innocent flower” echoes the hidden treachery of the Gunpowder Plot, warning how dangerous disguised treason can be.',
        },
      ],
    },
    tips: [
      'Link context to the play — don’t just state a fact.',
      'Show why it matters (e.g. the effect on the audience or meaning).',
      'Keep it relevant, concise and integrated with your analysis.',
    ],
    starters: [
      'For a Jacobean audience, …',
      'This reflects contemporary beliefs about …',
      'Shakespeare may have included this because …',
    ],
    practiceQuestion: 'Use what you have learned to answer a quick exam-style question with context.',
  },
  quizKey: 'context-macbeth',
};

export const mockContextQuiz: Quiz = {
  key: 'context-macbeth',
  kind: 'check',
  title: 'Quick Check: Context',
  questions: [
    {
      id: 'c1',
      tag: 'Context',
      prompt: 'Which king became Shakespeare’s patron in 1603?',
      options: [
        { id: 'a', label: 'Henry VIII' },
        { id: 'b', label: 'James I' },
        { id: 'c', label: 'Charles I' },
        { id: 'd', label: 'Edward VI' },
      ],
      answerId: 'b',
      explanation:
        'James I became king of England in 1603 and was a patron of Shakespeare, whose company became the King’s Men.',
      takeaway: 'Shakespeare wrote Macbeth to appeal to James I’s interests, including kingship, order and witchcraft.',
    },
    {
      id: 'c2',
      tag: 'Context',
      prompt: 'What did the Divine Right of Kings mean?',
      options: [
        { id: 'a', label: 'Kings were elected by Parliament' },
        { id: 'b', label: 'A king’s authority came from God' },
        { id: 'c', label: 'Kings could not be ambitious' },
        { id: 'd', label: 'Only Scottish kings could rule England' },
      ],
      answerId: 'b',
      explanation: 'Kings were believed to be chosen by God, so killing one was a sin as well as a crime.',
    },
    {
      id: 'c3',
      tag: 'Context',
      prompt: 'Which event in 1605 made audiences especially alert to treason?',
      options: [
        { id: 'a', label: 'The Spanish Armada' },
        { id: 'b', label: 'The Great Fire of London' },
        { id: 'c', label: 'The Gunpowder Plot' },
        { id: 'd', label: 'The Battle of Bosworth' },
      ],
      answerId: 'c',
      explanation: 'The Gunpowder Plot tried to kill James I and blow up Parliament, so treason was a live fear.',
    },
  ],
};
