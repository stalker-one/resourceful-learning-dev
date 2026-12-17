import { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useLocation, useNavigate } from 'react-router-dom';
import { IoCheckmarkCircleOutline } from 'react-icons/io5';
import { submitMistakeReport } from '../utils/api.js';

const TYPE_LABELS = {
  worksheet: 'Worksheet',
  quiz: 'Quiz',
  powerpoint: 'PowerPoint / Slides',
  video: 'Video',
  other: 'Resource',
};

export default function ReportMistake({
  contentType = 'other',
  contentTitle = '',
  contentUrl = '',
  resourceId = '',
  quizId = '',
  topicId = '',
  topicName = '',
  subject = '',
  className = '',
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  const typeLabel = TYPE_LABELS[contentType] || 'Resource';
  const title = contentTitle || typeLabel;

  const close = () => {
    setOpen(false);
    setError('');
    if (done) {
      setDescription('');
      setDone(false);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const details = description.trim();
    if (details.length < 5) {
      setError('Please describe the mistake (at least 5 characters).');
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      await submitMistakeReport({
        contentType,
        contentTitle: title,
        contentUrl,
        resourceId,
        quizId,
        topicId,
        topicName,
        subject,
        pagePath: location.pathname + (location.search || ''),
        description: details,
      });
      setDone(true);
      setDescription('');
    } catch (err) {
      if (err?.message?.toLowerCase().includes('unauthorized')) {
        const next = location.pathname + (location.search || '');
        navigate(`/login?next=${encodeURIComponent(next)}`);
        return;
      }
      setError(err?.message || 'Failed to submit report. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className={`inline-flex items-center gap-1 text-xs text-ink/50 hover:text-primary underline-offset-2 hover:underline transition-colors ${className}`}
        aria-label={`Report a mistake on ${title}`}
      >
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 20 20" fill="currentColor" className="w-3.5 h-3.5 shrink-0" aria-hidden>
          <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7-4a1 1 0 11-2 0 1 1 0 012 0zM9 9a.75.75 0 000 1.5v.25a.75.75 0 001.5 0v-.25a.75.75 0 00-1.5 0z" clipRule="evenodd" />
        </svg>
        Report mistake
      </button>

      {open && createPortal(
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '1rem',
            backgroundColor: 'rgba(11, 18, 32, 0.4)',
            backdropFilter: 'blur(4px)',
          }}
          onClick={close}
          role="presentation"
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '1rem',
              boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
              width: '100%',
              maxWidth: '28rem',
              overflow: 'hidden',
              border: '1px solid rgba(11, 18, 32, 0.1)',
            }}
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-labelledby="report-mistake-title"
          >
            <div style={{ padding: '1rem 1.25rem', borderBottom: '1px solid rgba(11, 18, 32, 0.1)', backgroundColor: 'rgba(251, 251, 248, 0.5)' }}>
              <h3 id="report-mistake-title" style={{ fontSize: '1.125rem', fontWeight: 600, color: '#0b1220', margin: 0 }}>Report a mistake</h3>
              <p style={{ fontSize: '0.75rem', color: 'rgba(11, 18, 32, 0.6)', marginTop: '0.25rem', marginBottom: 0 }}>Help us improve — tell us what&apos;s wrong with this content.</p>
            </div>

            {done ? (
              <div style={{ padding: '1.5rem', textAlign: 'center' }}>
                <IoCheckmarkCircleOutline style={{ fontSize: '1.875rem', marginBottom: '0.75rem', color: '#16a34a' }} aria-hidden />
                <p style={{ fontSize: '0.875rem', fontWeight: 500, color: '#0b1220', margin: 0 }}>Thank you! Your report has been sent.</p>
                <p style={{ fontSize: '0.75rem', color: 'rgba(11, 18, 32, 0.6)', marginTop: '0.5rem' }}>We&apos;ll review it shortly.</p>
                <button
                  type="button"
                  onClick={close}
                  style={{
                    marginTop: '1.25rem',
                    padding: '0.5rem 1rem',
                    borderRadius: '0.5rem',
                    backgroundColor: '#3a7dcc',
                    color: '#ffffff',
                    fontSize: '0.875rem',
                    fontWeight: 600,
                    border: 'none',
                    cursor: 'pointer',
                  }}
                >
                  Close
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} style={{ padding: '1.25rem' }}>
                <div style={{ borderRadius: '0.5rem', backgroundColor: 'rgba(11, 18, 32, 0.05)', border: '1px solid rgba(11, 18, 32, 0.1)', padding: '0.5rem 0.75rem', fontSize: '0.875rem', marginBottom: '1rem' }}>
                  <div style={{ fontSize: '0.625rem', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'rgba(11, 18, 32, 0.5)' }}>{typeLabel}</div>
                  <div style={{ fontWeight: 500, color: '#0b1220', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{title}</div>
                  {topicName && (
                    <div style={{ fontSize: '0.75rem', color: 'rgba(11, 18, 32, 0.6)', marginTop: '0.125rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{topicName}</div>
                  )}
                </div>

                <div style={{ marginBottom: '1rem' }}>
                  <label htmlFor="mistake-description" style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, color: 'rgba(11, 18, 32, 0.7)', marginBottom: '0.25rem' }}>
                    What&apos;s wrong?
                  </label>
                  <textarea
                    id="mistake-description"
                    rows={4}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="e.g. Question 3 has the wrong answer, or slide 5 has a typo…"
                    style={{
                      width: '100%',
                      padding: '0.75rem',
                      border: '1px solid rgba(11, 18, 32, 0.2)',
                      borderRadius: '0.5rem',
                      fontSize: '0.875rem',
                      resize: 'none',
                      boxSizing: 'border-box',
                      fontFamily: 'inherit',
                    }}
                    required
                    minLength={5}
                    maxLength={2000}
                  />
                </div>

                {error && <p style={{ fontSize: '0.75rem', color: '#dc2626', margin: '0 0 1rem 0' }}>{error}</p>}

                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '0.5rem' }}>
                  <button
                    type="button"
                    onClick={close}
                    disabled={submitting}
                    style={{
                      padding: '0.5rem 1rem',
                      borderRadius: '0.5rem',
                      border: '1px solid rgba(11, 18, 32, 0.2)',
                      backgroundColor: 'transparent',
                      fontSize: '0.875rem',
                      color: 'rgba(11, 18, 32, 0.7)',
                      cursor: 'pointer',
                    }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={submitting}
                    style={{
                      padding: '0.5rem 1rem',
                      borderRadius: '0.5rem',
                      backgroundColor: '#3a7dcc',
                      color: '#ffffff',
                      fontSize: '0.875rem',
                      fontWeight: 600,
                      border: 'none',
                      cursor: 'pointer',
                      opacity: submitting ? 0.6 : 1,
                    }}
                  >
                    {submitting ? 'Sending…' : 'Send report'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
