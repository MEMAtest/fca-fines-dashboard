/** The static HTML of a Research article: the same component the site shows, without the buttons. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MemoryRouter } from "react-router-dom";
import { ArticleDocument } from "../../src/components/article/ArticleDocument.js";
import { buildArticleModel, type AnyArticle } from "../../src/data/articleProduct/model.js";

export function renderResearchArticle(article: AnyArticle) {
  const model = buildArticleModel(article);
  const html = renderToStaticMarkup(createElement(MemoryRouter, null, createElement("div", { className: "ap-page" }, createElement(ArticleDocument, { model }))));
  return { model, html };
}
