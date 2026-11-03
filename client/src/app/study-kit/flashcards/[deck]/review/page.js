import { notFound } from "next/navigation";
import FlashcardDeck from "@/components/FlashcardDeck";
export const metadata = { title: "Review flashcards — SkillVexa" };

export default async function DeckReviewPage({ params }) {
  const { deck } = await params;
  if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(deck)) notFound();
  return <FlashcardDeck deckId={deck} mode="review" />;
}
