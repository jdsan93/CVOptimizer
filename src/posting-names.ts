const roleWord = /\b(?:engineer|developer|manager|analyst|designer|specialist|architect|consultant|director|lead|coordinator|tester|recruiter|administrator|assistant|scientist|writer|ingenier[oa]|desarrollador[ao]?|analista|diseñador[ao]?|gerente|especialista|arquitect[oa]|consultor[ao]?)\b/iu;

export function readPostingNames(posting: string) {
  const lines = posting.split(/\r?\n/u)
    .map((line) => line.trim().replace(/^#{1,6}\s+|^[-*]\s+/u, '').replaceAll('**', ''))
    .filter(Boolean);
  const labeled = (pattern: RegExp) => lines.find((line) => pattern.test(line))?.replace(pattern, '').trim() || undefined;
  const publisherLabel = /^(?:posting company|posted by|empresa anunciante|publicado por)\s*:\s*/iu;
  const companyLabel = /^(?:company|employer|empresa|empleador)\s*:\s*/iu;
  const company = labeled(publisherLabel)
    ?? labeled(companyLabel)
    ?? labeled(/^(?:why work at|why join|por qué trabajar en)\s+/iu)?.replace(/[:?¿]+$/u, '').trim();

  const header = lines.find((line) => !publisherLabel.test(line) && !companyLabel.test(line));
  const hiringSentence = lines.find((line) => /\b(?:looking for|we(?:['’]re| are) hiring|buscamos)\b/iu.test(line));
  const jobTitle = labeled(/^(?:job title|position|role|cargo|puesto|título del puesto)\s*:\s*/iu)
    ?? [
      hiringSentence?.match(/\b(?:looking for|hiring|buscamos)\s+(?:(?:an?|un[ao]?)\s+)?(.+?)(?=\s+(?:who|with|to|para|que)\s|[.!?,]|$)/iu)?.[1],
      header?.split(/\s+(?:for|at)\s+|[.!?]/iu, 1)[0],
    ].find((title) => title && title.length <= 84 && roleWord.test(title) && title.split(/\s+/u).length <= 10);

  return {
    company: company && !/^(?:confidential|confidencial|undisclosed|anonymous|n\/a|our (?:company|client|team)|nuestra empresa)\b/iu.test(company)
      ? company : undefined,
    jobTitle,
  };
}
