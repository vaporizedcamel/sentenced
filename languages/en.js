(() => {
registerLanguage("en", {
  functionWords: new Set("the a an of to in on at by for with from into onto about as and or but nor so if than that this these those there here i you he she it we they me him her us them my your his its our their mine yours not no do does did am is are was were be been have has had will would shall should can could may might must".split(" ")),
  formSuffixes: new Set(["", "s", "es", "ed", "d", "ing", "er", "ers", "est", "ies", "ied", "ier", "iest"]),
  formGroups: [["a", "an", "the"], ["this", "that", "these", "those"], ["he", "she", "it", "they", "we", "you"], ["him", "her", "them", "us", "me"],
       ["his", "her", "its", "their", "our", "your", "my"], ["is", "are", "was", "were", "be", "been"], ["do", "does", "did", "done"], ["have", "has", "had"]]
});
})();
