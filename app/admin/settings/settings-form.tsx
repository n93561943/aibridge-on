"use client";

import { useActionState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

import type { AiSettings } from "@/lib/ai/settings";

import { saveSettings, type SettingsState } from "./actions";

export function SettingsForm({
  homeHeroText,
  onlineJudgeUrl,
  boardUploadLimit,
  ai,
  contactEmail,
  levelThresholds,
  aiNewsCategories,
  defaultTagline,
}: {
  levelThresholds: string;
  aiNewsCategories: string;
  ai: AiSettings;
  homeHeroText: string;
  onlineJudgeUrl: string;
  boardUploadLimit: number;
  contactEmail: string;
  defaultTagline: string;
}) {
  const [state, action, pending] = useActionState<SettingsState, FormData>(saveSettings, {});
  const errors = state.errors ?? {};
  return (
    <form action={action} className="flex flex-col gap-6">
      <fieldset className="flex flex-col gap-2 rounded-xl border bg-background p-4">
        <legend className="px-1 font-semibold">홈 화면</legend>
        <Label htmlFor="homeHeroText">홈 문구</Label>
        <textarea
          id="homeHeroText"
          name="homeHeroText"
          defaultValue={homeHeroText}
          maxLength={200}
          rows={3}
          placeholder={defaultTagline}
          aria-invalid={!!errors.homeHeroText || undefined}
          aria-describedby="homeHeroText-hint homeHeroText-error"
          className="w-full rounded-lg border bg-transparent px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
        />
        <p id="homeHeroText-hint" className="text-xs text-muted-foreground">
          홈 맨 위 로고 아래에 보입니다. 비우면 기본 부제(&lsquo;{defaultTagline}&rsquo;)를 씁니다.
          줄바꿈도 그대로 보입니다.
        </p>
        <p id="homeHeroText-error" className="text-sm text-destructive empty:hidden">
          {errors.homeHeroText}
        </p>
      </fieldset>

      <fieldset className="flex flex-col gap-2 rounded-xl border bg-background p-4">
        <legend className="px-1 font-semibold">온라인 저지</legend>
        <Label htmlFor="onlineJudgeUrl">문제 주소 형식</Label>
        <Input
          id="onlineJudgeUrl"
          name="onlineJudgeUrl"
          inputMode="url"
          defaultValue={onlineJudgeUrl}
          placeholder="/judge/problems/{id}"
          aria-invalid={!!errors.onlineJudgeUrl || undefined}
          aria-describedby="onlineJudgeUrl-hint onlineJudgeUrl-error"
        />
        <p id="onlineJudgeUrl-hint" className="text-xs text-muted-foreground">
          차시의 &lsquo;온라인 저지 문제&rsquo; 버튼이 여는 주소입니다. 비우면 사이트 안 온라인
          저지(<code>/judge/problems/{"{id}"}</code>)로 연결되고, 로그인 회원에게 문제 제목과 해결
          여부가 보입니다. 바깥 저지를 쓰려면 <code>{"{id}"}</code> 자리가 들어간 https 주소를
          넣으세요. 헤더의 온라인 저지 메뉴 주소는 메뉴 관리에서 따로 정합니다.
        </p>
        <p id="onlineJudgeUrl-error" className="text-sm text-destructive empty:hidden">
          {errors.onlineJudgeUrl}
        </p>
        <Label htmlFor="levelThresholds" className="mt-2">
          레벨 기준표(누적 경험치)
        </Label>
        <Input
          id="levelThresholds"
          name="levelThresholds"
          inputMode="numeric"
          defaultValue={levelThresholds}
          aria-invalid={!!errors.levelThresholds || undefined}
          aria-describedby="levelThresholds-hint levelThresholds-error"
        />
        <p id="levelThresholds-hint" className="text-xs text-muted-foreground">
          Lv.1, Lv.2, …가 되는 누적 경험치를 쉼표로 나눠 씁니다. 첫 값은 0, 뒤로 갈수록 커져야 하며
          2~50단계까지 정할 수 있습니다. 경험치는 문제를 처음 맞힐 때 난이도별로 10·20·40·70·100을
          받습니다. 비우면 기본 기준표로 돌아갑니다. 바꾸면 모든 회원의 레벨이 바로 다시 계산됩니다.
        </p>
        <p id="levelThresholds-error" className="text-sm text-destructive empty:hidden">
          {errors.levelThresholds}
        </p>
      </fieldset>

      <fieldset className="flex flex-col gap-2 rounded-xl border bg-background p-4">
        <legend className="px-1 font-semibold">AI소식</legend>
        <Label htmlFor="aiNewsCategories">카테고리</Label>
        <textarea
          id="aiNewsCategories"
          name="aiNewsCategories"
          defaultValue={aiNewsCategories}
          rows={6}
          aria-invalid={!!errors.aiNewsCategories || undefined}
          aria-describedby="aiNewsCategories-hint aiNewsCategories-error"
          className="w-full max-w-sm rounded-lg border bg-transparent px-3 py-2 text-base outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 md:text-sm"
        />
        <p id="aiNewsCategories-hint" className="text-xs text-muted-foreground">
          한 줄에 하나씩, 최대 20개(각 20자 이하). 교사가 글을 쓸 때 이 중 하나를 고르고, 목록 위
          칩으로 걸러 볼 수 있습니다. 이미 쓴 글의 카테고리는 이름을 바꾸거나 지워도 그대로
          남습니다.
        </p>
        <p id="aiNewsCategories-error" className="text-sm text-destructive empty:hidden">
          {errors.aiNewsCategories}
        </p>
      </fieldset>

      <fieldset className="flex flex-col gap-2 rounded-xl border bg-background p-4">
        <legend className="px-1 font-semibold">문의처</legend>
        <Label htmlFor="contactEmail">문의 이메일</Label>
        <Input
          id="contactEmail"
          name="contactEmail"
          type="email"
          defaultValue={contactEmail}
          placeholder="contact@example.com"
          aria-invalid={!!errors.contactEmail || undefined}
          aria-describedby="contactEmail-hint contactEmail-error"
          className="max-w-sm"
        />
        <p id="contactEmail-hint" className="text-xs text-muted-foreground">
          개인정보처리방침·이용약관에 보이는 문의처입니다. 비우면 문의 줄이 빠집니다.
        </p>
        <p id="contactEmail-error" className="text-sm text-destructive empty:hidden">
          {errors.contactEmail}
        </p>
      </fieldset>

      <fieldset className="flex flex-col gap-2 rounded-xl border bg-background p-4">
        <legend className="px-1 font-semibold">게시판</legend>
        <Label htmlFor="boardUploadLimit">회원 이미지 업로드 한도(하루)</Label>
        <Input
          id="boardUploadLimit"
          name="boardUploadLimit"
          type="number"
          inputMode="numeric"
          min={0}
          max={1000}
          step={1}
          required
          defaultValue={boardUploadLimit}
          aria-invalid={!!errors.boardUploadLimit || undefined}
          aria-describedby="boardUploadLimit-hint boardUploadLimit-error"
          className="w-32"
        />
        <p id="boardUploadLimit-hint" className="text-xs text-muted-foreground">
          회원 한 명이 최근 24시간 동안 게시판 글에 올릴 수 있는 이미지 수입니다. 0이면 회원
          업로드를 막습니다. 관리자는 제한이 없습니다.
        </p>
        <p id="boardUploadLimit-error" className="text-sm text-destructive empty:hidden">
          {errors.boardUploadLimit}
        </p>
      </fieldset>

      <fieldset className="flex flex-col gap-3 rounded-xl border bg-background p-4">
        <legend className="px-1 font-semibold">AI 토론 주제</legend>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="aiEnabled" defaultChecked={ai.enabled} />
          AI 토론 주제 생성 켜기
        </label>
        <p className="text-xs text-muted-foreground">
          끄면 교사·관리자 모두 새로 생성할 수 없습니다(이미 공개한 대표 주제는 그대로 보입니다).
          Anthropic 콘솔에서도 월 사용 한도를 설정해 두세요(이중 안전장치).
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ["aiMonthlyBudgetKrw", "월 예산(원)", ai.monthlyBudgetKrw, 0, 10_000_000],
              ["usdKrwRate", "환율(원/달러)", ai.usdKrwRate, 100, 10_000],
              ["aiDailyLimitTeacher", "교사 일일 한도(회)", ai.dailyLimitTeacher, 0, 1000],
              ["aiDailyLimitAdmin", "관리자 일일 한도(회)", ai.dailyLimitAdmin, 0, 1000],
            ] as const
          ).map(([name, label, value, min, max]) => (
            <div key={name} className="flex flex-col gap-1">
              <Label htmlFor={name}>{label}</Label>
              <Input
                id={name}
                name={name}
                type="number"
                inputMode="numeric"
                min={min}
                max={max}
                step={1}
                required
                defaultValue={value}
                aria-invalid={!!errors[name] || undefined}
                aria-describedby={`${name}-error`}
              />
              <p id={`${name}-error`} className="text-sm text-destructive empty:hidden">
                {errors[name]}
              </p>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">
          이번 달 누적 비용이 월 예산에 닿으면 자동으로 멈춥니다. 비용은 모델 단가(환경변수)와 위
          환율로 계산합니다.
        </p>
      </fieldset>

      <p
        role="status"
        className={`text-sm empty:hidden ${state.ok ? "text-emerald-700" : "text-destructive"}`}
      >
        {state.message}
      </p>
      <Button type="submit" className="h-10 self-start" disabled={pending}>
        {pending ? "저장 중…" : "저장"}
      </Button>
    </form>
  );
}
