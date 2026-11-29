# 휘규찬 데일리: 어린이집 식단표 연동 설정

## 현재 반영된 기능
- 새 '어린이집 자료 관리' 섹션: 대상 월, JPG/PNG/PDF(최대 6MB) 업로드, 검토 화면, 승인 후 Meal Prep 반영
- Firebase Storage: 원본 업로드 경로 `daycare_uploads/{uid}/{documentId}.{jpg|png|pdf}`
- Firestore: `family_shared/main/daycare_documents`(원본 메타데이터/검토 기록), `family_shared/main/daycare_meals/{YYYY-MM}`(승인된 식단)
- 승인된 월이 있으면 Meal Prep의 월 선택기에 표시됨. 2026년 11월 하드코딩 데이터는 백업 겸 미등록 월 예시로 유지.
- AI 함수가 배포 전이거나 호출이 실패해도 직접 입력하여 승인하는 경로 제공.

## 반드시 별도로 설정해야 하는 항목
현재 GitHub 정적 페이지에 코드만 추가한 상태입니다. **Firebase Console의 보안 규칙이나 서버 함수는 자동 배포되지 않았습니다.** 관리자 계정 권한으로 아래 항목을 완료해야 합니다.

### 1) Firebase Storage 및 Blaze 요금제 확인
- Storage 버킷 활성화 및 필요 요금제를 확인하세요. 파일 업로드와 서버 함수가 요금을 발생시킬 수 있습니다.
- Storage Rules에 두 가족 UID만 접근하도록 허용하세요(가짜 UID를 그대로 적용하지 마세요).
- 다음 규칙을 **기존 규칙과 병합**하세요. 전체 규칙을 덮어쓰면 다른 서비스를 차단할 수 있습니다.

```js
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    match /daycare_uploads/{uid}/{fileName} {
      allow write: if request.auth != null
        && request.auth.uid == uid
        && request.auth.uid in ['FAMILY_UID_1', 'FAMILY_UID_2']
        && request.resource.size <= 6 * 1024 * 1024
        && request.resource.contentType in ['image/jpeg', 'image/png', 'application/pdf']
        && fileName.matches('^[A-Za-z0-9]{16,40}\\.(jpg|png|pdf)$');
      allow read: if request.auth != null
        && request.auth.uid in ['FAMILY_UID_1', 'FAMILY_UID_2'];
    }
  }
}
```

### 2) Firestore Rules 확인
`match /family_shared/main/{collection}/{document}` 처럼 신규 하위 컬렉션도 포괄하는 규칙이 있다면 그대로 적용될 수 있습니다. 그렇지 않다면 다음 경로에 가족 UID만 읽기/쓰기를 허용해야 합니다.

```js
match /family_shared/main/daycare_documents/{documentId} {
  allow read, write: if request.auth != null &&
    request.auth.uid in ['FAMILY_UID_1','FAMILY_UID_2'];
}
match /family_shared/main/daycare_meals/{monthId} {
  allow read, write: if request.auth != null &&
    request.auth.uid in ['FAMILY_UID_1','FAMILY_UID_2'];
}
```

**위 코드는 기존 `service cloud.firestore { match /databases/{database}/documents { ... } }` 내부에 병합해야 하는 예시입니다.**

### 3) Firebase Functions 배포
1. Firebase CLI 로그인과 `ye-kim-family` 프로젝트 선택.
2. `functions` 폴더에서 `npm install`.
3. API 키를 서버 Secret Manager에 안전하게 등록: `firebase functions:secrets:set OPENAI_API_KEY --project ye-kim-family`.
4. 가족 UID 허용 목록을 함수 서버 환경변수 `FAMILY_UIDS`로 설정(쉼표로 구분). `functions/.env`에 `FAMILY_UIDS=UID1,UID2`를 지정할 수 있지만 **공개 저장소에 .env를 커밋하면 안 됩니다**. 로컬에서만 설정하세요.
5. `firebase deploy --only functions:analyzeDaycareMenu --project ye-kim-family`.
6. callable 함수는 `asia-northeast3`(서울) 리전으로 배포됩니다. 브라우저 코드도 동일 리전을 사용합니다.

### 4) 테스트
1. 로그인 후 '어린이집 자료 관리'를 펼침.
2. 대상 월 선택 → 파일 업로드 → AI 추출 결과 검토.
3. 오인식된 메뉴 수정. 빈 날짜는 저장하지 않음.
4. '확인 후 Meal Prep 반영' 클릭. 승인 전에는 실서비스 식단에 영향을 주지 않음.
5. Meal Prep 월 선택기에서 승인된 월 확인. 다른 기기로도 동기화되는지 점검.

## 운영 보안
- API 키를 GitHub HTML, JS 또는 Firestore에 저장하지 마세요.
- 어린이집 문서에 아동 개인정보가 포함될 수 있어, 가능한 식단표 이미지만 업로드하고 다른 사람 정보는 제거하세요.
- 원본 파일은 Storage의 비공개 파일로 유지하세요. 공개 다운로드 URL을 저장하거나 공유하지 않습니다.
- 승인된 같은 달을 다시 저장하면 해당 월 문서가 교체됩니다. 백업이 필요하면 내보내기/버전 기능을 추가하세요.
- AI 분석은 오류가 있을 수 있어 반드시 부모 확인 후 반영합니다.
- `daycare_documents`의 삭제 기능과 원본 자동 정리는 아직 구현되지 않았습니다. Storage 사용량 및 보존 기간을 점검하세요.
