import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  getOverview,
  linkTeacher,
  listClasses,
  listReports,
  listTeachers,
  unlinkTeacher,
  updateSchool,
} from './api';

const keys = {
  overview: ['school-hub', 'overview'] as const,
  teachers: ['school-hub', 'teachers'] as const,
  classes: ['school-hub', 'classes'] as const,
  reports: ['school-hub', 'reports'] as const,
};

export function useSchoolOverview() {
  return useQuery({ queryKey: keys.overview, queryFn: getOverview });
}

export function useSchoolTeachers() {
  return useQuery({
    queryKey: keys.teachers,
    queryFn: listTeachers,
    select: (data) => data.teachers,
  });
}

export function useSchoolClasses() {
  return useQuery({
    queryKey: keys.classes,
    queryFn: listClasses,
    select: (data) => data.classes,
  });
}

export function useSchoolReports() {
  return useQuery({
    queryKey: keys.reports,
    queryFn: listReports,
    select: (data) => data.students,
  });
}

function invalidateAll(client: ReturnType<typeof useQueryClient>) {
  void client.invalidateQueries({ queryKey: ['school-hub'] });
}

export function useUpdateSchool() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => updateSchool(name),
    onSuccess: () => invalidateAll(client),
  });
}

export function useLinkTeacher() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (email: string) => linkTeacher(email),
    onSuccess: () => invalidateAll(client),
  });
}

export function useUnlinkTeacher() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unlinkTeacher(id),
    onSuccess: () => invalidateAll(client),
  });
}
