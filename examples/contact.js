"use strict";

const byId = (id) => document.getElementById(id);
const form = byId("contact-form");
const fields = [...form.querySelectorAll("input, textarea")];
const editor = byId("contact-editor");
const list = byId("contact-list");
const saveButton = byId("save-contact");
const formError = byId("form-error");
const announcement = byId("form-announcement");
const scenarioButtons = ["use-invalid-email", "use-duplicate-email", "use-offline"].map(byId);
const existingEmail = "used@example.com";
const contacts = [{ name: "周宁", email: existingEmail, note: "示例联系人" }];
const errorSources = new WeakMap();
let saving = false;
let failNextSave = false;
let announcementTimer;

function fieldError(field) {
  if (field.required && !field.value.trim()) {
    return field.name === "name" ? "请输入姓名。" : "请输入邮箱。";
  }
  if (field.name === "email" && field.validity.typeMismatch) return "请输入有效的邮箱地址。";
  if (field.name === "note" && [...field.value].length > 200) return "请将备注缩短至 200 字以内。";
  return "";
}

function showFieldError(field, message, source = "client") {
  const error = byId(`${field.id}-error`);
  error.textContent = message;
  field.setAttribute("aria-invalid", message ? "true" : "false");
  const descriptions = field.name === "note" ? ["note-hint"] : [];
  if (message) descriptions.push(error.id);
  if (descriptions.length) field.setAttribute("aria-describedby", descriptions.join(" "));
  else field.removeAttribute("aria-describedby");

  if (message) errorSources.set(field, source);
  else errorSources.delete(field);
}

for (const field of fields) {
  field.addEventListener("blur", () => {
    if (saving || errorSources.get(field) === "server") return;
    const message = fieldError(field);
    showFieldError(field, message);
    if (message) {
      clearTimeout(announcementTimer);
      announcement.textContent = "";
      announcementTimer = setTimeout(() => {
        const error = byId(`${field.id}-error`);
        if (error.textContent === message) announcement.textContent = message;
      }, 300);
    }
  });
  field.addEventListener("input", () => {
    const source = errorSources.get(field);
    if (source === "server" || (source === "client" && !fieldError(field))) {
      showFieldError(field, "");
      announcement.textContent = "";
    }
  });
}

function setSaving(value) {
  saving = value;
  byId("contact-fields").disabled = value;
  for (const button of scenarioButtons) button.disabled = value;
  saveButton.textContent = value ? "保存中…" : "保存";
}

async function createContact(values) {
  await new Promise((resolve) => setTimeout(resolve, 650));
  if (failNextSave) {
    failNextSave = false;
    return { formError: "模拟网络连接失败，请重试。" };
  }
  if (contacts.some((contact) => contact.email.toLowerCase() === values.email.toLowerCase())) {
    return { emailError: "邮箱已被使用，请更换邮箱。" };
  }
  contacts.push(values);
  return {};
}

function resetEditor() {
  clearTimeout(announcementTimer);
  form.reset();
  formError.textContent = "";
  announcement.textContent = "";
  for (const field of fields) showFieldError(field, "");
}

function showList(message = "") {
  const items = contacts.map(({ name, email, note }) => {
    const item = document.createElement("li");
    item.textContent = note ? `${name} · ${email} · ${note}` : `${name} · ${email}`;
    return item;
  });
  byId("contacts").replaceChildren(...items);
  editor.hidden = true;
  byId("contact-scenarios").hidden = true;
  list.hidden = false;
  byId("contact-status").textContent = message;
  byId("contact-list-title").focus();
}

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (saving) return;
  formError.textContent = "";
  clearTimeout(announcementTimer);
  announcement.textContent = "";
  let firstInvalid;
  for (const field of fields) {
    const message = errorSources.get(field) === "server"
      ? byId(`${field.id}-error`).textContent
      : fieldError(field);
    showFieldError(field, message, errorSources.get(field));
    if (message && !firstInvalid) firstInvalid = field;
  }
  if (firstInvalid) {
    firstInvalid.focus();
    return;
  }

  const values = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, value.trim()]));
  setSaving(true);
  const result = await createContact(values);
  setSaving(false);
  byId("contact-scenario-status").textContent = "";

  if (result.emailError) {
    const email = byId("email");
    showFieldError(email, result.emailError, "server");
    email.focus();
  } else if (result.formError) {
    formError.textContent = result.formError;
    saveButton.focus();
  } else {
    resetEditor();
    showList("联系人已添加。");
  }
});

byId("cancel-contact").addEventListener("click", () => {
  if (fields.some((field) => field.value) && !window.confirm("放弃这次填写的联系人信息？")) return;
  failNextSave = false;
  byId("contact-scenario-status").textContent = "";
  resetEditor();
  showList();
});

byId("new-contact").addEventListener("click", () => {
  list.hidden = true;
  editor.hidden = false;
  byId("contact-scenarios").hidden = false;
  byId("name").focus();
});

function setEmailExample(value) {
  const email = byId("email");
  email.value = value;
  showFieldError(email, "");
  email.focus();
}

byId("use-invalid-email").addEventListener("click", () => setEmailExample("abc"));
byId("use-duplicate-email").addEventListener("click", () => {
  const name = byId("name");
  if (!name.value.trim()) {
    name.value = "测试联系人";
    showFieldError(name, "");
  }
  setEmailExample(existingEmail);
});
byId("use-offline").addEventListener("click", () => {
  failNextSave = true;
  byId("contact-scenario-status").textContent = "本次填写会保留。下一次有效提交将模拟网络错误。";
});

setSaving(false);
