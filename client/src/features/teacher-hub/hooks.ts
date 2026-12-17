import { useMemo } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getClassCode,
  getClassHomework,
  getReports,
  linkStudent,
  listStudents,
  rotateClassCode,
  unlinkStudent,
  type TeacherWorksheet,
} from './api';
import { fromWorksheets, type HomeworkItem } from './homework';

const keys = {
  students: ['teacher-hub', 'students'] as const,
  classCode: ['teacher-hub', 'class'] as const,
  reports: ['teacher-hub', 'reports'] as const,
};

export function useLinkedStudents() {
  return useQuery({
    queryKey: keys.students,
    queryFn: listStudents,
    select: (data) => data.students,
  });
}

export function useLinkStudent() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (email: string) => linkStudent(email),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: keys.students });
      void client.invalidateQueries({ queryKey: keys.reports });
      void client.invalidateQueries({ queryKey: keys.classCode });
    },
  });
}

export function useUnlinkStudent() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unlinkStudent(id),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: keys.students });
      void client.invalidateQueries({ queryKey: keys.reports });
      void client.invalidateQueries({ queryKey: keys.classCode });
    },
  });
}

export function useClassCode() {
  return useQuery({ queryKey: keys.classCode, queryFn: getClassCode });
}

export function useRotateClassCode() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: rotateClassCode,
    onSuccess: () => client.invalidateQueries({ queryKey: keys.classCode }),
  });
}

export function useClassReports() {
  return useQuery({
    queryKey: keys.reports,
    queryFn: getReports,
    select: (data) => data.students,
  });
}

/**
 * The class's homework list (#935). Reads the #934 endpoint; while that is not deployed (404, or
 * any failure) the list is rebuilt from worksheet assignments and only worksheets can be set.
 */
export function useClassHomework(classroomId: string, studentIds: string[], sheets: TeacherWorksheet[] | undefined) {
  const homework = useQuery({
    queryKey: homeworkKey(classroomId),
    queryFn: () => getClassHomework(classroomId),
    enabled: Boolean(classroomId),
    retry: false,
  });
  const serverReady = homework.isSuccess;
  const items = useMemo<HomeworkItem[]>(
    () => (serverReady ? homework.data.homework : fromWorksheets(sheets ?? [], studentIds)),
    [serverReady, homework.data, sheets, studentIds],
  );
  /** Each student's homework, set and finished (#1049); empty until the server answers. */
  const tally = useMemo(
    () => new Map((homework.data?.students ?? []).map((row) => [row.id, row])),
    [homework.data],
  );
  return { items, tally, serverReady, loading: homework.isLoading };
}

export function homeworkKey(classroomId: string) {
  return ['teacher', 'homework', classroomId] as const;
}
