import type { Metadata } from "next";

import { getContactEmail } from "@/lib/settings/queries";
import { siteConfig } from "@/lib/site";

export const metadata: Metadata = { title: "개인정보처리방침" };

/** 이 방침이 적용되기 시작한 날짜. 내용을 크게 바꾸면 날짜도 함께 올린다(7일 전 공고). */
const EFFECTIVE_DATE = "2026-12-25";
/** 직전 개정 내용과 공고일(시행일까지 맨 위에 안내) */
const REVISION_NOTE = {
  announcedAt: "2026-12-18",
  summary: "온라인 저지(코드 제출·채점·랭킹·대회) 이용에 따른 수집 항목·이용 목적·공개 범위 추가",
};

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="grid gap-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      <div className="grid gap-2 text-sm text-muted-foreground">{children}</div>
    </section>
  );
}

/**
 * 개인정보처리방침(P8, SPEC 8장). {siteConfig.name}은 「AI Bridge 모델을 통한 실천적 AI 교육
 * 구축」 연구의 일환으로 운영하는 비영리 교육 사이트이며, 사업자가 아니다. 여기 적힌 내용은
 * 실제 코드 동작(수집 항목·보유 기간·위탁 업체)과 일치해야 한다 - 바꿀 때 코드도 함께 확인한다.
 */
export default async function PrivacyPage() {
  const contactEmail = await getContactEmail();

  return (
    <div className="container-site grid max-w-2xl gap-6 py-8 sm:py-12">
      <div className="grid gap-1">
        <h1 className="text-2xl font-bold">개인정보처리방침</h1>
        <p className="text-sm text-muted-foreground">시행일 {EFFECTIVE_DATE}</p>
        <p className="text-sm text-muted-foreground">
          개정 안내({REVISION_NOTE.announcedAt} 공고): {REVISION_NOTE.summary}
        </p>
      </div>

      <p className="text-sm">
        {siteConfig.name}({siteConfig.description})은 「AI Bridge 모델을 통한 실천적 AI 교육 구축」
        연구의 일환으로 운영하는 비영리 교육 사이트입니다. 이 방침은 회원이 사이트를 쓰면서 맡기는
        개인정보를 어떻게 수집·이용·보관하는지 알려 드립니다.
      </p>

      <Section title="1. 수집하는 개인정보 항목과 수집 방법">
        <ul className="list-disc space-y-1 pl-5">
          <li>모든 회원(가입 시 직접 입력): 이메일, 닉네임</li>
          <li>교사 신청 회원(직접 입력): 소속 학교, 직급, 담당 과목</li>
          <li>만 14세 미만 회원(직접 입력): 법정대리인(보호자) 이메일, 동의 여부와 동의 시각</li>
          <li>
            로그인 과정에서 Supabase Auth가 자동으로 만드는 이메일 인증 코드(일회용, 수 분 뒤 만료)
          </li>
          <li>서비스 이용 중 회원이 직접 작성한 게시물·댓글·업로드 이미지</li>
          <li>
            온라인 저지 이용 시(회원이 제출할 때 생성): 제출한 소스 코드, 채점 결과(결과·실행 시간·
            메모리·오류 메시지), 제출 시각, 문제 해결 기록과 경험치, 대회 참가 기록
          </li>
        </ul>
      </Section>

      <Section title="2. 이용 목적">
        <ul className="list-disc space-y-1 pl-5">
          <li>회원 식별과 로그인(이메일 인증 코드)</li>
          <li>게시판에서 작성자 표시, 신고·제재 처리</li>
          <li>교사 자격 확인(교사 전용 자료·AI 토론 주제 생성 기능 제공 여부 판단)</li>
          <li>만 14세 미만 회원의 법정대리인 동의 확인(개인정보 보호법에 따른 의무)</li>
          <li>공지·안내 메일 발송(로그인 코드, 보호자 동의 요청 등 서비스 운영에 필요한 경우만)</li>
          <li>
            온라인 저지: 제출한 코드의 채점, 레벨·랭킹·대회 스코어보드 운영. 제출 현황·랭킹·
            스코어보드에는{" "}
            <strong className="text-foreground">
              닉네임과 결과(채점 결과·시간·해결 수·경험치)
            </strong>
            가 다른 사람에게도 보입니다. 소스 코드와 오류 메시지는 본인과 관리자만 볼 수 있고, 진행
            중인 대회의 제출은 대회가 끝날 때까지 본인만 봅니다.
          </li>
        </ul>
      </Section>

      <Section title="3. 보유 및 이용 기간">
        <ul className="list-disc space-y-1 pl-5">
          <li>회원 탈퇴 시까지 보관하며, 탈퇴하면 즉시 삭제합니다.</li>
          <li>
            만 14세 미만 회원이 가입 후 7일 안에 법정대리인 동의를 받지 못하면 계정과 개인정보를
            자동으로 삭제합니다.
          </li>
          <li>로그인만 하고 가입 정보 입력을 마치지 않은 계정은 7일 뒤 자동으로 삭제합니다.</li>
          <li>게시판에 작성한 글은 지우면 휴지통에 보관되다가 30일 뒤 영구 삭제됩니다.</li>
          <li>댓글은 지우면 내용이 그 자리에서 바로 비워집니다(답글 구조만 남습니다).</li>
          <li>
            온라인 저지 제출(소스 코드 포함)·해결 기록·경험치·대회 참가 기록은 탈퇴할 때 함께
            삭제됩니다.
          </li>
        </ul>
      </Section>

      <Section title="4. 제3자 제공">
        <p>
          {siteConfig.name}은 법령에 특별한 규정이 있거나 수사기관이 적법한 절차로 요청하는 경우를
          제외하고, 회원의 개인정보를 외부에 제공하지 않습니다.
        </p>
      </Section>

      <Section title="5. 개인정보 처리 위탁">
        <p>
          서비스 운영을 위해 아래 업체에 업무를 위탁하고 있으며, 각 업체는 위탁 목적 범위에서만
          정보를 처리합니다.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Supabase(회원 데이터베이스·로그인 인증·파일 저장, 서울 리전)</li>
          <li>Resend(로그인 코드·보호자 동의 요청 이메일 발송)</li>
          <li>Vercel(웹사이트 호스팅)</li>
          <li>
            온라인 저지 채점 서버(운영자가 관리하는 클라우드 가상 서버): 제출한 소스 코드를 격리된
            환경에서 실행해 채점하고 결과만 데이터베이스에 저장합니다. 채점 서버에는 회원을 식별하는
            이메일·닉네임·회원 번호를 보내지 않습니다.
          </li>
          <li>
            Anthropic(교사가 AI 토론 주제 생성 기능을 쓸 때만, 그 차시 본문 요약과 설정값을 전달 -
            회원을 식별하는 이메일·닉네임은 보내지 않으며, 생성된 주제와 비용만 저장합니다)
          </li>
        </ul>
      </Section>

      <Section title="6. 만 14세 미만 아동의 개인정보 처리">
        <p>
          만 14세 미만 회원이 가입하면 법정대리인(보호자)에게 동의 요청 메일을 보내고, 보호자가
          메일의 안내에 따라 동의해야 모든 회원 기능을 쓸 수 있습니다. 보호자는 동의 전 수집 항목과
          이용 목적을 확인할 수 있으며, 동의하지 않으면 계정과 개인정보가 자동으로 삭제됩니다.
        </p>
        <p>
          보호자 동의를 기다리는 동안에는 온라인 저지에 코드를 제출할 수 없고, 랭킹에도 나오지
          않습니다.
        </p>
      </Section>

      <Section title="7. 이용자의 권리와 행사 방법">
        <p>
          회원은 언제든지 [내 정보]에서 닉네임을 수정하거나 회원 탈퇴(개인정보 삭제)를 할 수
          있습니다. 그 밖의 열람·정정 요청은 아래 문의처로 연락해 주시면 지체 없이 처리합니다.
        </p>
      </Section>

      <Section title="8. 개인정보의 안전성 확보 조치">
        <ul className="list-disc space-y-1 pl-5">
          <li>
            데이터베이스 접근 권한을 행이 단위로 제한(RLS)하고, 화면·서버·DB 세 단계에서 권한을 다시
            검사합니다.
          </li>
          <li>
            관리자 전용 키는 서버 코드에서만 쓰고, 어떤 경우에도 브라우저로 내려보내지 않습니다.
          </li>
          <li>
            회원이 올린 글·댓글의 HTML은 그대로 렌더링하지 않고, 정해진 서식(BlockNote)만 그립니다.
          </li>
        </ul>
      </Section>

      <Section title="9. 쿠키">
        <p>
          로그인 상태를 유지하기 위한 세션 쿠키만 사용합니다. 광고·추적 목적의 쿠키는 쓰지 않습니다.
        </p>
      </Section>

      <Section title="10. 문의처">
        {contactEmail ? (
          <p>
            개인정보 관련 문의는{" "}
            <a href={`mailto:${contactEmail}`} className="font-medium text-foreground underline">
              {contactEmail}
            </a>
            로 연락해 주세요.
          </p>
        ) : (
          <p>문의처를 준비하고 있습니다.</p>
        )}
      </Section>

      <Section title="11. 개정 고지">
        <p>
          이 방침을 바꾸면 시행일 7일 전부터 이 페이지에 바뀐 내용을 안내합니다. 회원에게 불리한
          변경은 더 전에 알려 드립니다.
        </p>
      </Section>
    </div>
  );
}
