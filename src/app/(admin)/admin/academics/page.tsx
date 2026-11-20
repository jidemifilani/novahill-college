import type { Metadata } from 'next';

import { ApiAction } from '@/components/admin/api-action';
import { AdminPageHeader } from '@/components/admin/page-header';
import { Tab, TabList, TabPanel, Tabs } from '@/components/ui/disclosure';
import { Badge, Card } from '@/components/ui/surface';
import { Table, Td, Th, Tr } from '@/components/ui/table';
import { actorFromUser } from '@/lib/auth/actor';
import { requireStaffPermission } from '@/lib/auth/guards';
import { CLASS_LEVEL_LABEL, STREAM_LABEL, TERM_LABEL } from '@/lib/labels';
import { can } from '@/lib/rbac/guard';
import { formatDate } from '@/lib/utils';
import {
  listAssignments,
  listClasses,
  listSessions,
  listSubjects,
} from '@/server/academic-service';
import { listTeachingStaff } from '@/server/user-service';

import {
  AssignmentForm,
  ClassDialog,
  SessionDialog,
  SubjectDialog,
  TermDialog,
} from './academic-forms';

export const metadata: Metadata = { title: 'Classes & subjects' };

export default async function AcademicsPage() {
  const user = await requireStaffPermission('academic.read');
  const [sessions, classes, subjects, staff, assignments] = await Promise.all([
    listSessions(actorFromUser(user)),
    listClasses(),
    listSubjects(),
    listTeachingStaff(),
    listAssignments({}),
  ]);
  const teachers = staff.map((person) => ({
    id: person.id,
    name: `${person.firstName} ${person.lastName}`,
  }));

  return (
    <>
      <AdminPageHeader
        title="Classes & subjects"
        description="The academic structure behind score sheets, report cards and the calendar."
      />
      <Tabs defaultValue="terms">
        <TabList label="Academic structure">
          <Tab value="terms">Sessions &amp; terms</Tab>
          <Tab value="classes">Classes</Tab>
          <Tab value="subjects">Subjects</Tab>
          <Tab value="assignments">Teacher assignments</Tab>
        </TabList>

        <TabPanel value="terms">
          {can(user, 'term.manage') ? (
            <div className="mb-4 flex flex-wrap gap-2">
              <SessionDialog />
              {sessions.length > 0 ? (
                <TermDialog
                  sessions={sessions.map((session) => ({ id: session.id, name: session.name }))}
                />
              ) : null}
            </div>
          ) : null}
          <div className="grid gap-4 lg:grid-cols-2">
            {sessions.map((session) => (
              <Card key={session.id} as="section" aria-label={`Session ${session.name}`}>
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h2 className="text-fg text-lg font-semibold">{session.name}</h2>
                  {session.isCurrent ? <Badge tone="success">Current</Badge> : null}
                </div>
                {session.terms.length === 0 ? (
                  <p className="text-muted text-sm">No terms yet.</p>
                ) : (
                  <ul className="flex flex-col gap-2">
                    {session.terms.map((term) => (
                      <li
                        key={term.id}
                        className="bg-glass-strong flex flex-wrap items-center justify-between gap-2 rounded-md px-3 py-2"
                      >
                        <span className="text-sm">
                          <span className="text-fg font-medium">{TERM_LABEL[term.name]}</span>
                          <span className="text-subtle block text-xs">
                            {formatDate(term.startsOn)} to {formatDate(term.endsOn)}
                          </span>
                        </span>
                        {term.isCurrent ? (
                          <Badge tone="success">Current term</Badge>
                        ) : can(user, 'term.manage') ? (
                          <ApiAction
                            endpoint={`/api/admin/academics/terms/${term.id}/current`}
                            variant="ghost"
                            success={`${TERM_LABEL[term.name]}, ${session.name} is now the current term`}
                            confirm={{
                              title: 'Make this the current term?',
                              description:
                                'Score sheets and the dashboard default to the current term. Nothing is deleted.',
                              confirmLabel: 'Set as current',
                              tone: 'primary',
                            }}
                          >
                            Set as current
                          </ApiAction>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                )}
              </Card>
            ))}
          </div>
        </TabPanel>

        <TabPanel value="classes">
          {can(user, 'class.manage') ? (
            <div className="mb-4">
              <ClassDialog
                teachers={teachers}
                defaults={{
                  level: 'JSS1',
                  arm: '',
                  stream: 'GENERAL',
                  capacity: 35,
                  formTeacherId: '',
                }}
              />
            </div>
          ) : null}
          <Table caption="Classes">
            <thead>
              <tr>
                <Th>Class</Th>
                <Th>Level</Th>
                <Th>Stream</Th>
                <Th>Students</Th>
                <Th>Form teacher</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {classes.map((item) => (
                <Tr key={item.id}>
                  <Td className="font-medium">{item.name}</Td>
                  <Td className="text-muted">{CLASS_LEVEL_LABEL[item.level]}</Td>
                  <Td className="text-muted">{STREAM_LABEL[item.stream]}</Td>
                  <Td className="tabular-nums">
                    {item._count.students}/{item.capacity}
                  </Td>
                  <Td className="text-muted">
                    {item.formTeacher
                      ? `${item.formTeacher.firstName} ${item.formTeacher.lastName}`
                      : 'Not assigned'}
                  </Td>
                  <Td className="text-right">
                    {can(user, 'class.manage') ? (
                      <ClassDialog
                        classId={item.id}
                        teachers={teachers}
                        defaults={{
                          level: item.level,
                          arm: item.arm,
                          stream: item.stream,
                          capacity: item.capacity,
                          formTeacherId: item.formTeacherId ?? '',
                        }}
                      />
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TabPanel>

        <TabPanel value="subjects">
          {can(user, 'subject.manage') ? (
            <div className="mb-4">
              <SubjectDialog
                defaults={{ code: '', name: '', levels: [], streams: [], isCore: false }}
              />
            </div>
          ) : null}
          <Table caption="Subjects">
            <thead>
              <tr>
                <Th>Code</Th>
                <Th>Subject</Th>
                <Th>Levels</Th>
                <Th>Streams</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {subjects.map((subject) => (
                <Tr key={subject.id}>
                  <Td className="font-medium tabular-nums">{subject.code}</Td>
                  <Td>
                    {subject.name}{' '}
                    {subject.isCore ? (
                      <Badge tone="gold" className="ml-1">
                        Core
                      </Badge>
                    ) : null}
                  </Td>
                  <Td className="text-muted">
                    {subject.levels.map((level) => CLASS_LEVEL_LABEL[level]).join(', ')}
                  </Td>
                  <Td className="text-muted">
                    {subject.streams.length
                      ? subject.streams.map((stream) => STREAM_LABEL[stream]).join(', ')
                      : 'All'}
                  </Td>
                  <Td className="text-right">
                    {can(user, 'subject.manage') ? (
                      <SubjectDialog
                        subjectId={subject.id}
                        defaults={{
                          code: subject.code,
                          name: subject.name,
                          levels: subject.levels,
                          streams: subject.streams,
                          isCore: subject.isCore,
                        }}
                      />
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TabPanel>

        <TabPanel value="assignments">
          {can(user, 'assignment.manage') ? (
            <Card className="mb-4">
              <h2 className="text-fg mb-3 text-lg font-semibold">Assign a teacher</h2>
              <AssignmentForm
                teachers={teachers}
                classes={classes.map((item) => ({
                  id: item.id,
                  name: item.name,
                  level: item.level,
                  stream: item.stream,
                }))}
                subjects={subjects.map((subject) => ({
                  id: subject.id,
                  name: subject.name,
                  levels: subject.levels,
                  streams: subject.streams,
                }))}
              />
            </Card>
          ) : null}
          <Table caption="Teacher assignments">
            <thead>
              <tr>
                <Th>Teacher</Th>
                <Th>Class</Th>
                <Th>Subject</Th>
                <Th>
                  <span className="sr-only">Actions</span>
                </Th>
              </tr>
            </thead>
            <tbody>
              {assignments.map((assignment) => (
                <Tr key={assignment.id}>
                  <Td>
                    {assignment.user.firstName} {assignment.user.lastName}
                  </Td>
                  <Td className="text-muted">{assignment.class.name}</Td>
                  <Td className="text-muted">{assignment.subject.name}</Td>
                  <Td className="text-right">
                    {can(user, 'assignment.manage') ? (
                      <ApiAction
                        endpoint={`/api/admin/academics/assignments/${assignment.id}`}
                        method="DELETE"
                        variant="ghost"
                        success="Assignment removed"
                        confirm={{
                          title: 'Remove this assignment?',
                          description:
                            'The teacher will no longer be able to edit this score sheet. Existing scores are kept.',
                          confirmLabel: 'Remove',
                        }}
                      >
                        Remove
                      </ApiAction>
                    ) : null}
                  </Td>
                </Tr>
              ))}
            </tbody>
          </Table>
        </TabPanel>
      </Tabs>
    </>
  );
}
