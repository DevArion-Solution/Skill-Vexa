import { notFound } from "next/navigation";
import FlashcardDeck from "@/components/FlashcardDeck";
export const metadata = { title: "Flashcards — SkillVexa" };

export default async function DeckPage({ params }) {
  const { deck } = await params;
  if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(deck)) notFound();
  return <FlashcardDeck deckId={deck} />;
}
