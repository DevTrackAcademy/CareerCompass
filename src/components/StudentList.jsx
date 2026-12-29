import { Card, ChangeButton, Item, List } from './Console';
import { LocalDate } from './LocalDate';
import { ExceptionButton, NextSurveyLine } from './NextSurvey';
import { StudentAnswers } from './StudentAnswers';
import { TestNote } from './TestBanner';
import { LIST_LIMIT } from '@/src/lib/roles';

const YEARS = ['1st', '2nd', '3rd', '4th', '5th', '6th'];

function resultLine(result) {
  if (!result.suggestsDirections || result.leading.length === 0) return 'Latest completed survey: no direction stands out yet.';
  return `Latest completed survey: ${result.leading.join(', ')}`;
}

/** `students` holds everyone the server sent. */
const limitText = (students) => (students.length >= LIST_LIMIT ? `This page shows only ${LIST_LIMIT} students. Those who are waiting come first.` : undefined);

const collegeLine = ({ collegeStatus, collegeName, unlistedCollegeName }) => (collegeStatus === 'rejected' ? `Declined by ${collegeName}` : unlistedCollegeName && `College: ${unlistedCollegeName}`);

/** The server sends only what this person may see. */
function StudentList({ students, empty, canApprove, showCollege }) {
  return (
    <>
      {students.some(({ result }) => result?.isTest) && <TestNote />}
      <List empty={empty}>
        {students.map((student) => (
          <Item
            key={student.userId}
            title={student.name}
            badge={student.collegeStatus === 'pending' ? 'Waiting' : null}
            lines={[
              showCollege && collegeLine(student),
              [student.email, student.phoneNumber].filter(Boolean).join(' • '),
              student.course ? `${student.course}, ${student.department}. ${YEARS[student.yearOfStudy - 1]} year, graduates in ${student.graduationYear}` : 'Not studying at a college',
              student.rollNumber && `Roll number ${student.rollNumber}`,
              student.result && resultLine(student.result),
              student.result === null && 'No completed survey yet.',
              // Only for Super Admins.
              student.next && <NextSurveyLine next={student.next} />,
            ]}
          >
            {student.result && (
              <span className="self-center font-mono text-mono-sm text-light-on-surface-muted dark:text-dark-on-surface-muted">
                <LocalDate iso={student.result.closedAt} />
              </span>
            )}
            {student.result?.attemptId && <StudentAnswers attemptId={student.result.attemptId} name={student.name} isTest={student.result.isTest} />}
            {student.next && <ExceptionButton userId={student.userId} name={student.name} next={student.next} />}
            {canApprove && student.collegeStatus === 'pending' && (
              <ChangeButton path={`/students/${student.userId}`} body={{ decision: 'approve' }} color="main">
                Approve
              </ChangeButton>
            )}
            {canApprove && (
              <ChangeButton path={`/students/${student.userId}`} body={{ decision: 'reject' }} color="danger" confirm={student.collegeStatus === 'pending' ? 'Decline this student?' : 'Remove from the college?'}>
                {student.collegeStatus === 'pending' ? 'Decline' : 'Remove'}
              </ChangeButton>
            )}
          </Item>
        ))}
      </List>
    </>
  );
}

export const OtherStudents = ({ students }) => (
  <Card title="Students" text={students.length >= LIST_LIMIT ? `This page shows only ${LIST_LIMIT} students.` : undefined}>
    <StudentList students={students} empty="There are no such students." showCollege />
  </Card>
);

/** The two lists of one college: those who wait, and its students. */
export function StudentCards({ students, sees = true, approves = true }) {
  const inStatus = (status) => students.filter(({ collegeStatus }) => collegeStatus === status);
  return (
    <>
      {approves && (
        <Card title="Waiting for approval" text="These students chose this college. Approve only those who really study there.">
          <StudentList students={inStatus('pending')} empty="Nobody is waiting." canApprove />
        </Card>
      )}
      {sees && (
        <Card title="Students" text={limitText(students)}>
          <StudentList students={inStatus('approved')} empty="There are no approved students yet." canApprove={approves} />
        </Card>
      )}
    </>
  );
}
