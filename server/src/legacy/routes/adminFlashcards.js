import express from 'express';
import { adminAuth } from '../middleware/adminAuth.js';
import FlashcardDeck from '../models/FlashcardDeck.js';
import Flashcard from '../models/Flashcard.js';

const router = express.Router();

// Decks
router.get('/flashcard-decks', adminAuth, async (req, res) => {
  const rows = await FlashcardDeck.find({}).sort({ createdAt: -1 }).lean();
  res.json(rows);
});
router.post('/flashcard-decks', adminAuth, async (req, res) => {
  try { const doc = await FlashcardDeck.create(req.body); res.status(201).json(doc); } catch (err) { res.status(400).json({ message: err.message }); }
});
router.put('/flashcard-decks/:id', adminAuth, async (req, res) => {
  try { const doc = await FlashcardDeck.findByIdAndUpdate(req.params.id, req.body, { new: true }); res.json(doc); } catch (err) { res.status(400).json({ message: err.message }); }
});
router.delete('/flashcard-decks/:id', adminAuth, async (req, res) => {
  try { await FlashcardDeck.findByIdAndDelete(req.params.id); await Flashcard.deleteMany({ deckId: req.params.id }); res.json({ success: true }); } catch (err) { res.status(400).json({ message: err.message }); }
});

// Cards
router.get('/flashcards', adminAuth, async (req, res) => {
  const q = {};
  if (req.query.deckId) q.deckId = req.query.deckId;
  const rows = await Flashcard.find(q).sort({ createdAt: -1 }).lean();
  res.json(rows);
});
router.post('/flashcards', adminAuth, async (req, res) => {
  try { const doc = await Flashcard.create(req.body); res.status(201).json(doc); } catch (err) { res.status(400).json({ message: err.message }); }
});
router.put('/flashcards/:id', adminAuth, async (req, res) => {
  try { const doc = await Flashcard.findByIdAndUpdate(req.params.id, req.body, { new: true }); res.json(doc); } catch (err) { res.status(400).json({ message: err.message }); }
});
router.delete('/flashcards/:id', adminAuth, async (req, res) => {
  try { await Flashcard.findByIdAndDelete(req.params.id); res.json({ success: true }); } catch (err) { res.status(400).json({ message: err.message }); }
});

export default router;