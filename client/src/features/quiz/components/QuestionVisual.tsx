import { questionVisual, visualFromPayload, type VisualPayload } from '../../../core/visuals';
import { VisualFigure } from '../../../core/visuals/VisualFigure';

/**
 * The picture a question is about, or the one that helps with it.
 *
 * Two different things, and the difference matters:
 *
 * - **`payload`** is the picture the question was *written with* — eight stars, two groups of
 *   six and three. Without it "How many stars can you see?" has no answer, so it is drawn for
 *   every year group and the question is not shown at all if it fails to draw (#911).
 * - **`text`** is the fallback: a picture worked out from the question's own numbers, counters
 *   for "3 + 4", a bar for "a quarter of 12". Nothing depends on it, so it is offered only to
 *   the younger tones and declined whenever the question is not a shape it can draw honestly.
 *
 * The drawing itself lives in `core/visuals`, because a flashcard needs exactly the same shapes.
 * What stays here is the decision: *whether* this question gets a picture at all.
 */
export function QuestionVisualFigure({
  text,
  show,
  payload,
}: {
  text: string;
  show: boolean;
  payload?: VisualPayload | null;
}) {
  const given = visualFromPayload(payload);
  const visual = given ?? (show ? questionVisual(text) : null);
  return <VisualFigure visual={visual} playful={show} />;
}
