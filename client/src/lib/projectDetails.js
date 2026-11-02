export function projectDetails(project) {
  const tech = project.technologies.join(" and ");
  return {
    ...project,
    subtitle: `A hands-on ${project.topic.toLowerCase()} case built around real business data`,
    sections: [
      {
        title: "Case Description",
        body: [
          `In this ${project.type.toLowerCase()}, you step into the role of an analyst at a fast-growing online learning company. The product team has shipped new features and wants to know whether they changed how students learn.`,
          `Your job is to use ${tech} to explore the data, answer the team's questions and present clear, evidence-based recommendations.`,
        ],
      },
      {
        title: "Project requirements",
        body: [`You need ${tech} installed on your computer. Everything else—datasets, instructions and a solution walkthrough—is included in the project files.`],
      },
      {
        title: "Project files",
        body: ["The dataset has been anonymised to protect user privacy. You will receive the raw files, a short data dictionary and step-by-step tasks for the guided version of the project."],
      },
      {
        title: "Project tasks",
        list: ["Load and inspect the dataset", "Clean and prepare the data", "Answer the business questions", "Visualize your key findings", "Summarise your recommendations"],
      },
    ],
  };
}
