# Firebase Security Rules案

このファイルはルールの例です。GitHub Pages の更新だけでは Firebase に反映されません。適用時は現在の管理者 UID と既存の制限を維持し、対象の条件を既存ルールに組み込んでください。

## Cloud Firestore Rules

`sortOrder` を新規に指定する場合と変更する場合は、1〜999 の整数に限定します。順番が未設定の資料の追加、既存の順番に触れないタグ編集や画像差し替えは引き続き可能です。対象の書き込みを無条件で許可する既存の `allow` と併用しないでください。

```js
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    function isAdmin() {
      let ADMIN_UID = 'AutvrLYLvOfLUHhSbnVSaQMe9AT2';
      return request.auth != null && request.auth.uid == ADMIN_UID;
    }

    function validOrder(data) {
      return data.sortOrder is int && data.sortOrder >= 1 && data.sortOrder <= 999;
    }

    match /materials/{materialId} {
      allow read: if true;
      allow create: if isAdmin() && (!('sortOrder' in request.resource.data)
        || validOrder(request.resource.data));
      allow update: if isAdmin()
        && (!request.resource.data.diff(resource.data).affectedKeys().hasAny(['sortOrder'])
          || validOrder(request.resource.data));
      allow delete: if isAdmin();
    }
  }
}
```

## Cloud Storage Rules

```js
rules_version = '2';
service firebase.storage {
  match /b/{bucket}/o {
    function isAdmin() {
      let ADMIN_UID = 'AutvrLYLvOfLUHhSbnVSaQMe9AT2';
      return request.auth != null && request.auth.uid == ADMIN_UID;
    }

    match /users/{userId}/images/{fileName} {
      allow read: if true;
      allow create, update: if isAdmin()
        && request.auth.uid == userId
        && request.resource.size <= 10 * 1024 * 1024
        && request.resource.contentType.matches('image/.*');
      allow delete: if isAdmin() && request.auth.uid == userId;
    }
  }
}
```
