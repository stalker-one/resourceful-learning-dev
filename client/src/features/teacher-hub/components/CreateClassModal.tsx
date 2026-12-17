import { useState, type FormEvent } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { IoPeople } from 'react-icons/io5';
import { Button, Input, Modal, Select, useToast } from '../../../ui';
import { CLASS_YEAR_GROUPS, createClassroom, type ClassYearGroup, type TeacherClassroom } from '../../classrooms/api';
import styles from './Dialogs.module.css';

/** Subjects offered on the form; a class can have none. */
const SUBJECTS = ['Maths', 'English', 'Science', 'Biology', 'Chemistry', 'Physics', 'History', 'Geography', 'Computing', 'Languages', 'Other'];

type Props = {
  open: boolean;
  onClose: () => void;
  onCreated?: (room: TeacherClassroom) => void;
};

/**
 * Create a new class (#1049): a name, and optionally a subject and a year group. The class then
 * shows in the list with its join code.
 */
export function CreateClassModal({ open, onClose, onCreated }: Props) {
  const toast = useToast();
  const client = useQueryClient();
  const [name, setName] = useState('');
  const [subject, setSubject] = useState('');
  const [yearGroup, setYearGroup] = useState<ClassYearGroup | ''>('');
  const [touched, setTouched] = useState(false);

  const create = useMutation({
    mutationFn: () => createClassroom(name.trim(), { subject, yearGroup }),
    onSuccess: (room) => {
      client.invalidateQueries({ queryKey: ['teacher', 'classrooms'] });
      client.invalidateQueries({ queryKey: ['teacher', 'overview'] });
      toast.success(`Class “${room.name}” created.`);
      setName('');
      setSubject('');
      setYearGroup('');
      setTouched(false);
      onCreated?.(room);
      onClose();
    },
    onError: (err: Error) => toast.error(err.message),
  });

  const missing = touched && !name.trim();

  function submit(event: FormEvent) {
    event.preventDefault();
    setTouched(true);
    if (!name.trim()) return;
    create.mutate();
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="md"
      title={
        <span className={styles.titleRow}>
          <span className={styles.titleIcon} aria-hidden>
            <IoPeople />
          </span>
          <span>
            <span className={styles.title}>Create a new class</span>
            <span className={styles.subtitle}>Set up a class and invite your students.</span>
          </span>
        </span>
      }
    >
      <form className={styles.form} onSubmit={submit} noValidate>
        <Input
          label={
            <>
              Class name <span className={styles.required}>*</span>
            </>
          }
          value={name}
          maxLength={80}
          placeholder="e.g. Y8 Maths"
          autoFocus
          error={missing ? 'Give the class a name.' : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        <div className={styles.twoCols}>
          <Select
            label={
              <>
                Subject <span className={styles.optional}>(optional)</span>
              </>
            }
            value={subject}
            placeholder="Select subject"
            options={SUBJECTS.map((s) => ({ value: s, label: s }))}
            onChange={(event) => setSubject(event.target.value)}
          />
          <Select
            label="Year group"
            value={yearGroup}
            placeholder="Select year group"
            options={CLASS_YEAR_GROUPS.map((y) => ({ value: y, label: y }))}
            onChange={(event) => setYearGroup(event.target.value as ClassYearGroup)}
          />
        </div>
        <div className={styles.actions}>
          <Button type="button" variant="secondary" className={styles.cancel} onClick={onClose}>
            Cancel
          </Button>
          <Button type="submit" className={styles.primary} loading={create.isPending}>
            Create Class
          </Button>
        </div>
      </form>
    </Modal>
  );
}
