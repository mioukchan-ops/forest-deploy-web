/** 경로: src/shared/domain/input-format.ts. 역할: 입력 중 허용 문자 계약. 입력: 형식·작성 중 문자열. 출력: 허용 여부. 문자를 제거해 금액을 바꾸지 않으며 최종 길이/범위/업무 검증은 기존 폼과 서버가 담당한다. */
export type InputFormat =
  | "digits"
  | "integer"
  | "decimal"
  | "signed-decimal"
  | "korean"
  | "korean-english"
  | "english"
  | "english-numeric"
  | "code"
  | "slug"
  | "key"
  | "phone"
  | "digits-hyphen"
  | "date";

// 입력칸과 서버의 연락처 형식 계약. 빈 값의 필수 여부는 Field.required가 결정한다.
export const emailPattern = "[^\\s@]+@[^\\s@]+\\.[^\\s@]+";
export const phonePattern =
  "(?:(?:02|0(?:1[016789]|[3-7][0-9]|50[0-9]|80))(?: |-)?[0-9]{3,4}(?: |-)?[0-9]{4}|" +
  "1[568][0-9]{2}(?: |-)?[0-9]{4}|" +
  "\\+82(?: |-)?(?:\\(0\\)(?: |-)?)?(?:2|1[016789]|[3-7][0-9]|50[0-9]|80)(?: |-)?[0-9]{3,4}(?: |-)?[0-9]{4}|" +
  "\\+[1-9][0-9]{6,14})(?: ?# ?[0-9]{1,5})?";

const formats: Record<InputFormat, RegExp> = {
  digits: /^[0-9]*$/,
  integer: /^[0-9]*$/,
  decimal: /^[0-9]*(?:\.[0-9]*)?$/,
  "signed-decimal": /^-?[0-9]*(?:\.[0-9]*)?$/,
  korean: /^[\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3 ]*$/,
  "korean-english": /^[A-Za-z\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3 .'·-]*$/,
  english: /^[A-Za-z ]*$/,
  "english-numeric": /^[A-Za-z0-9]*$/,
  code: /^[A-Za-z0-9_-]*$/,
  slug: /^[a-z0-9-]*$/,
  key: /^[a-z0-9_]*$/,
  phone: /^[0-9+()# -]*$/,
  "digits-hyphen": /^[0-9-]*$/,
  date: /^[0-9-]*$/,
};

export function acceptsInput(value: string, format?: InputFormat) {
  return !format || formats[format].test(value);
}

export function groupInputNumber(value: string) {
  const [whole, fraction] = value.split(".");
  const grouped = whole.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  return fraction === undefined ? grouped : `${grouped}.${fraction}`;
}

/** 명시적 HTML 계약으로만 자동 적용한다. 항목명이나 운영 콘텐츠를 추측해서 제한하지 않는다. */
export function resolveInputFormat(props: {
  inputFormat?: InputFormat;
  type?: string;
  inputMode?: string;
  pattern?: string;
  min?: string | number;
  step?: string | number;
}): InputFormat | undefined {
  if (props.inputFormat) return props.inputFormat;
  if (props.type === "number") {
    if (props.min !== undefined && Number(props.min) < 0)
      return "signed-decimal";
    return props.step === "any" ||
      (props.step !== undefined && Number(props.step) % 1 !== 0)
      ? "decimal"
      : "integer";
  }
  if (props.inputMode === "decimal")
    return props.pattern?.startsWith("-?") ? "signed-decimal" : "decimal";
  if (props.inputMode === "numeric") return "digits";
  if (props.type === "tel") return "phone";
  if (props.pattern?.startsWith("[A-Za-z0-9]")) return "code";
  if (props.pattern?.startsWith("[a-z0-9]")) return "slug";
  if (props.pattern?.startsWith("[a-z][a-z0-9_]")) return "key";
  return undefined;
}

export function formatPattern(format?: InputFormat) {
  // 기존 pattern이 없는 이름/영문 전용 필드의 최종 문자 검증이다.
  if (format === "english") return "(?=.*[A-Za-z])[A-Za-z ]+";
  if (format === "korean-english")
    return /(?=.*[A-Za-z\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3])[A-Za-z\u1100-\u11ff\u3130-\u318f\uac00-\ud7a3 .'\u00b7\x2d]+/
      .source;
  return undefined;
}
