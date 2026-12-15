import type { Metadata } from "next";
import Link from "next/link";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { requireTeacher } from "@/lib/auth/current-user";
import { listSavedDiscussionGroups } from "@/lib/ai/discussion-mine";

import { SavedDiscussionItem } from "./saved-item";

export const metadata: Metadata = { title: "내 토론 주제 보관함" };

/** /me/discussions(F-09): 교사가 저장한 토론 주제를 차시별로 모아 본다. 활동 중인 교사 이상만. */
export default async function MyDiscussionsPage() {
  const { id } = await requireTeacher("/me/discussions");
  const groups = await listSavedDiscussionGroups(id);

  return (
    <div className="container-site flex max-w-2xl flex-col gap-6 py-8 sm:py-12">
      <div className="flex flex-col gap-1">
        <Link href="/me" className="text-sm text-muted-foreground hover:underline">
          ← 내 정보
        </Link>
        <h1 className="text-2xl font-bold">내 토론 주제 보관함</h1>
        <p className="text-sm text-muted-foreground">
          차시에서 [내 보관함에 저장]을 누른 토론 주제를 차시별로 모아 봅니다.
        </p>
      </div>

      {groups.length === 0 ? (
        <p className="text-sm text-muted-foreground">아직 저장한 토론 주제가 없습니다.</p>
      ) : (
        groups.map((group) => (
          <Card key={group.postId ?? "none"}>
            <CardHeader>
              <CardTitle>
                <h2>
                  {group.href ? (
                    <Link href={group.href} className="hover:underline">
                      {group.postTitle}
                    </Link>
                  ) : (
                    group.postTitle
                  )}
                </h2>
              </CardTitle>
              <CardDescription>{group.items.length}개 저장됨</CardDescription>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {group.items.map((item) => (
                <SavedDiscussionItem key={item.generationId} {...item} />
              ))}
            </CardContent>
          </Card>
        ))
      )}
    </div>
  );
}
