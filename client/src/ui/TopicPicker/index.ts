/**
 * The three-column curriculum picker (#1106).
 *
 * Built for flashcards as `DeckPicker`, and shared from here because Test Me in 5 and Worksheet
 * Builder now ask the same question: key stage and year, then subject, then unit and topic. It
 * lives in `ui` rather than in a feature because a feature may not import another feature's
 * files, and three tools needing it is the definition of shared.
 */
export { TopicPicker } from './TopicPicker';
export type { TopicPickerProps } from './TopicPicker';
