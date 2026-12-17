import { useEffect, useState } from 'react';
import {
  createFlashcard,
  createFlashcardDeck,
  deleteFlashcard,
  deleteFlashcardDeck,
  getFlashcardDecks,
  getFlashcards,
} from '../../../utils/api.js';
import { DataTable } from '../../../ui/DataTable/DataTable';
import { FormField, TextAreaField, TextInput } from '../../../ui/FormField/FormField';
import { EmptyState } from '../../../ui/EmptyState/EmptyState';
import { AdminPage } from '../../../ui/layout/AdminPage';
import { useAdminAuth } from '../hooks/useAdminAuth';

type Deck = { _id: string; title?: string; tags?: string[] };
type Card = { _id: string; question?: string; tags?: string[] };

export default function FlashcardsPage() {
  const ready = useAdminAuth();
  const [decks, setDecks] = useState<Deck[]>([]);
  const [cards, setCards] = useState<Card[]>([]);
  const [selectedDeckId, setSelectedDeckId] = useState('');
  const [newDeck, setNewDeck] = useState({ title: '', tags: '' });
  const [newCard, setNewCard] = useState({ question: '', answer: '', tags: '' });

  const reloadDecks = async () => {
    const rows = await getFlashcardDecks();
    setDecks(Array.isArray(rows) ? rows : []);
  };

  useEffect(() => {
    if (!ready) return;
    reloadDecks().catch(() => setDecks([]));
  }, [ready]);

  if (!ready) return null;

  return (
    <AdminPage title="Flashcards" description="Create decks and cards">
      <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
        <section className="rounded-xl border bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold">Decks</h2>
          <form
            className="mb-4 space-y-3"
            onSubmit={async (event) => {
              event.preventDefault();
              try {
                await createFlashcardDeck({
                  title: newDeck.title,
                  tags: newDeck.tags.split(',').map((item) => item.trim()).filter(Boolean),
                });
                setNewDeck({ title: '', tags: '' });
                await reloadDecks();
              } catch {
                alert('Failed to create deck');
              }
            }}
          >
            <FormField label="Title" htmlFor="deck-title">
              <TextInput id="deck-title" value={newDeck.title} onChange={(e) => setNewDeck({ ...newDeck, title: e.target.value })} />
            </FormField>
            <FormField label="Tags" htmlFor="deck-tags">
              <TextInput id="deck-tags" value={newDeck.tags} onChange={(e) => setNewDeck({ ...newDeck, tags: e.target.value })} />
            </FormField>
            <button type="submit" className="rounded bg-primary px-4 py-2 text-white">Create Deck</button>
          </form>
          <DataTable
            rows={decks}
            rowKey={(row) => row._id}
            emptyTitle="No decks yet"
            columns={[
              { id: 'title', header: 'Title', sortable: true, sortValue: (row) => row.title || '', render: (row) => row.title },
              { id: 'tags', header: 'Tags', render: (row) => (row.tags || []).join(', ') || '—' },
            ]}
            actions={(row) => (
              <div className="flex gap-2">
                <button type="button" className="rounded border px-2 py-1 text-xs" onClick={async () => {
                  setSelectedDeckId(row._id);
                  try {
                    setCards(await getFlashcards(row._id));
                  } catch {
                    setCards([]);
                  }
                }}
                >
                  Open
                </button>
                <button type="button" className="rounded bg-red-600 px-2 py-1 text-xs text-white" onClick={async () => {
                  try {
                    await deleteFlashcardDeck(row._id);
                    await reloadDecks();
                    if (selectedDeckId === row._id) {
                      setSelectedDeckId('');
                      setCards([]);
                    }
                  } catch {
                    alert('Delete failed');
                  }
                }}
                >
                  Delete
                </button>
              </div>
            )}
          />
        </section>
        <section className="rounded-xl border bg-white p-6">
          <h2 className="mb-4 text-lg font-semibold">Cards {selectedDeckId ? '' : '(select a deck)'}</h2>
          {!selectedDeckId ? <EmptyState title="Select a deck" description="Open a deck to add and review cards." /> : (
            <>
              <form
                className="mb-4 space-y-3"
                onSubmit={async (event) => {
                  event.preventDefault();
                  try {
                    await createFlashcard({
                      deckId: selectedDeckId,
                      question: newCard.question,
                      answer: newCard.answer,
                      tags: newCard.tags.split(',').map((item) => item.trim()).filter(Boolean),
                    });
                    setNewCard({ question: '', answer: '', tags: '' });
                    setCards(await getFlashcards(selectedDeckId));
                  } catch {
                    alert('Failed to create card');
                  }
                }}
              >
                <FormField label="Question" htmlFor="card-q">
                  <TextInput id="card-q" value={newCard.question} onChange={(e) => setNewCard({ ...newCard, question: e.target.value })} />
                </FormField>
                <FormField label="Answer" htmlFor="card-a">
                  <TextAreaField id="card-a" value={newCard.answer} onChange={(e) => setNewCard({ ...newCard, answer: e.target.value })} />
                </FormField>
                <FormField label="Tags" htmlFor="card-tags">
                  <TextInput id="card-tags" value={newCard.tags} onChange={(e) => setNewCard({ ...newCard, tags: e.target.value })} />
                </FormField>
                <button type="submit" className="rounded bg-primary px-4 py-2 text-white">Add Card</button>
              </form>
              <DataTable
                rows={cards}
                rowKey={(row) => row._id}
                emptyTitle="No cards in this deck"
                columns={[
                  { id: 'question', header: 'Question', render: (row) => row.question },
                  { id: 'tags', header: 'Tags', render: (row) => (row.tags || []).join(', ') || '—' },
                ]}
                actions={(row) => (
                  <button type="button" className="rounded bg-red-600 px-2 py-1 text-xs text-white" onClick={async () => {
                    try {
                      await deleteFlashcard(row._id);
                      setCards(await getFlashcards(selectedDeckId));
                    } catch {
                      alert('Delete failed');
                    }
                  }}
                  >
                    Delete
                  </button>
                )}
              />
            </>
          )}
        </section>
      </div>
    </AdminPage>
  );
}
