import type { Metadata } from "next";
import Link from "next/link";

import { getContactEmail } from "@/lib/settings/queries";
import { siteConfig } from "@/lib/site";

export const metadata: Metadata = { title: "이용약관" };

/** 이 약관이 적용되기 시작한 날짜. 내용을 크게 바꾸면 날짜도 함께 올린다(7일 전 공고). */
const EFFECTIVE_DATE = "2026-12-25";
/** 직전 개정 내용과 공고일(시행일까지 맨 위에 안내) */
const REVISION_NOTE = {
  announcedAt: "2026-12-18",
  summary: "온라인 저지 이용 조항(제11조) 추가, 이후 조항 번호 변경",
};

function Section({
  no,
  title,
  children,
}: {
  no: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-2">
      <h2 className="text-lg font-semibold">
        제{no}조 ({title})
      </h2>
      <div className="grid gap-2 text-sm text-muted-foreground">{children}</div>
    </section>
  );
}

/**
 * 이용약관(P8, SPEC 8장). {siteConfig.name}은 연구 목적의 비영리 교육 사이트라 상업 서비스용
 * 약관과 다르다. 신고·숨김·정지·강제 탈퇴 등 여기 적은 운영 규칙은 실제 관리자 화면(P5·P6)
 * 동작과 일치해야 한다 - 바꿀 때 코드도 함께 확인한다.
 */
export default async function TermsPage() {
  const contactEmail = await getContactEmail();

  return (
    <div className="container-site grid max-w-2xl gap-6 py-8 sm:py-12">
      <div className="grid gap-1">
        <h1 className="text-2xl font-bold">이용약관</h1>
        <p className="text-sm text-muted-foreground">시행일 {EFFECTIVE_DATE}</p>
        <p className="text-sm text-muted-foreground">
          개정 안내({REVISION_NOTE.announcedAt} 공고): {REVISION_NOTE.summary}
        </p>
      </div>

      <p className="text-sm">
        이 약관은 {siteConfig.name}({siteConfig.description}) 이용과 관련해 운영자와 회원의 권리·
        의무·책임 사항을 정합니다. {siteConfig.name}은 「AI Bridge 모델을 통한 실천적 AI 교육 구축」
        연구의 일환으로 운영하는 비영리 교육 사이트이며, 영리 목적의 상업 서비스가 아닙니다.
      </p>

      <Section no={1} title="목적">
        <p>
          이 약관은 {siteConfig.name}이 제공하는 수업 자료 열람, 게시판, AI 토론 주제 생성, 온라인
          저지 등 서비스(이하 &ldquo;서비스&rdquo;)의 이용 조건과 절차, 운영자와 회원의
          권리·의무·책임 사항을 정하는 것을 목적으로 합니다.
        </p>
      </Section>

      <Section no={2} title="정의">
        <ul className="list-disc space-y-1 pl-5">
          <li>&ldquo;회원&rdquo;이란 이메일로 가입해 서비스를 이용하는 사람을 말합니다.</li>
          <li>
            &ldquo;교사&rdquo;란 회원 중 소속 학교·직급·과목 정보를 제출해 관리자 승인을 받은 사람을
            말하며, 교사 전용 자료 열람과 AI 토론 주제 생성 기능을 추가로 쓸 수 있습니다.
          </li>
          <li>&ldquo;게시물&rdquo;이란 회원이 서비스에 올린 글·댓글·이미지를 말합니다.</li>
          <li>
            &ldquo;온라인 저지&rdquo;란 프로그래밍 문제에 코드를 제출하면 자동으로 채점해 결과를
            알려 주는 서비스(문제·제출·랭킹·대회)를 말합니다.
          </li>
        </ul>
      </Section>

      <Section no={3} title="약관의 효력과 변경">
        <p>
          이 약관은 서비스 화면에 게시해 효력이 생깁니다. 약관을 바꾸면 시행일 7일 전부터 이
          페이지에 안내하며, 회원에게 불리한 변경은 더 전에 알립니다. 변경 후에도 계속 서비스를
          이용하면 바뀐 약관에 동의한 것으로 봅니다.
        </p>
      </Section>

      <Section no={4} title="회원가입">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            이메일로 받은 로그인 코드를 확인하고 닉네임 등 가입 정보를 입력하면 가입이 완료됩니다.
          </li>
          <li>
            만 14세 미만인 경우 법정대리인(보호자)의 이메일 동의를 받아야 모든 회원 기능을 쓸 수
            있습니다. 정해진 기간 안에 동의가 없으면 가입이 취소되고 정보가 삭제됩니다 (
            <Link href="/privacy" className="underline underline-offset-2">
              개인정보처리방침
            </Link>{" "}
            참고).
          </li>
          <li>
            교사 권한은 가입 후 별도로 신청하며, 관리자가 제출 정보를 확인해 승인하거나 반려할 수
            있습니다.
          </li>
        </ul>
      </Section>

      <Section no={5} title="서비스의 제공과 변경·중단">
        <p>
          연구·운영 사정에 따라 서비스 내용을 추가·변경하거나, 점검·장애 등으로 일시 중단할 수
          있습니다. 서비스를 완전히 종료할 때는 미리 이 페이지와 로그인 화면에 안내합니다.
        </p>
      </Section>

      <Section no={6} title="회원의 의무와 금지 행위">
        <p>회원은 게시판을 포함한 서비스 이용 중 다음 행위를 해서는 안 됩니다.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>광고·도배 등 서비스 운영을 방해하는 행위</li>
          <li>다른 사람에 대한 욕설·비방 등 명예를 훼손하는 행위</li>
          <li>본인 또는 타인의 개인정보를 허락 없이 노출하는 행위</li>
          <li>청소년에게 부적절한 내용, 그 밖에 법령이나 공서양속에 어긋나는 행위</li>
          <li>
            다른 회원의 계정을 도용하거나 서비스를 정상적인 방법이 아닌 방법으로 이용하는 행위
          </li>
        </ul>
      </Section>

      <Section no={7} title="게시물의 관리">
        <p>
          회원은 자신이 쓴 글·댓글을 언제든지 수정·삭제할 수 있습니다. 다른 회원은 부적절한 게시물을
          신고할 수 있고, 관리자는 신고 내용을 확인해 게시물을 숨기거나 숨김을 풀 수 있습니다.
          삭제한 글은 휴지통에 30일 보관된 뒤 영구 삭제되며, 삭제한 댓글은 내용이 그 자리에서 바로
          비워집니다.
        </p>
      </Section>

      <Section no={8} title="이용 제한">
        <p>
          회원이 제6조의 금지 행위를 반복하거나 그 정도가 무거운 경우, 관리자는 이용 정지 또는 강제
          탈퇴 조치를 할 수 있습니다. 이용 정지·강제 탈퇴에 이의가 있으면 아래 문의처로 연락해
          소명할 수 있고, 운영자는 소명 내용을 확인해 조치를 다시 검토합니다.
        </p>
      </Section>

      <Section no={9} title="회원 탈퇴">
        <p>
          회원은 [내 정보] 화면에서 언제든지 탈퇴할 수 있으며, 탈퇴하면 개인정보는
          개인정보처리방침에 따라 즉시 삭제됩니다. 다만 다른 회원이 단 댓글의 답글 구조처럼,
          삭제해도 서비스 운영에 필요한 최소한의 흔적은 남을 수 있습니다.
        </p>
      </Section>

      <Section no={10} title="AI 토론 주제 생성 기능 이용">
        <p>
          AI가 만든 토론 주제는 수업 보조 자료이며, 사실 관계나 적합성이 완벽하다고 보장하지
          않습니다. 교사는 학생에게 공개하기 전에 내용을 검토할 책임이 있습니다. 운영자는 예산· 남용
          방지를 위해 이용 횟수를 제한할 수 있습니다.
        </p>
      </Section>

      <Section no={11} title="온라인 저지 이용">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            제출한 코드는 채점을 위해 운영자의 채점 서버에서 실행됩니다. 코드는 제출한 회원과
            관리자만 볼 수 있고, 닉네임과 채점 결과·해결 수·경험치는 제출 현황·랭킹·대회
            스코어보드에서 다른 사람에게도 보입니다.
          </li>
          <li>
            채점 서버를 공격하거나 과도하게 쓰는 코드(외부 접속 시도, 시스템 파일 접근, 일부러
            자원을 다 쓰는 코드 등)를 제출하거나, 대회 중 다른 사람의 코드를 받아 내는 등 부정한
            방법을 쓰면 해당 제출·대회 기록을 무효로 하고 제8조에 따라 이용을 제한할 수 있습니다.
          </li>
          <li>
            제출은 10초에 1번만 할 수 있고, 대회 제출은 대회 시간 안에만 받습니다. 채점 서버 점검
            중에는 제출이 대기 상태로 저장되었다가 점검이 끝나면 순서대로 채점됩니다.
          </li>
          <li>
            채점 결과는 운영자가 준비한 테스트 데이터 기준이며, 오류가 확인되면 운영자가 문제나
            테스트 데이터를 고칠 수 있습니다(이미 끝난 채점 결과는 바뀌지 않을 수 있습니다).
          </li>
        </ul>
      </Section>

      <Section no={12} title="면책 조항">
        <p>
          {siteConfig.name}은 연구·교육 목적의 비영리 서비스로, 천재지변이나 운영자가 통제할 수 없는
          사유로 서비스를 제공하지 못한 경우 책임을 지지 않습니다. 서비스에 링크된 외부 사이트의
          내용에 대해서는 책임지지 않습니다. 회원이 올린 게시물의 내용에 대한 책임은 작성한 회원에게
          있습니다.
        </p>
      </Section>

      <Section no={13} title="문의처와 분쟁 해결">
        {contactEmail ? (
          <p>
            이 약관이나 서비스 이용에 관한 문의는{" "}
            <a href={`mailto:${contactEmail}`} className="font-medium text-foreground underline">
              {contactEmail}
            </a>
            로 연락해 주시면 성실히 답변합니다.
          </p>
        ) : (
          <p>문의처를 준비하고 있습니다.</p>
        )}
      </Section>

      <p className="text-xs text-muted-foreground">
        부칙: 이 약관은 {EFFECTIVE_DATE}부터 시행합니다.
      </p>
    </div>
  );
}
