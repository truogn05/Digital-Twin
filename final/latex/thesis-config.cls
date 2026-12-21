\NeedsTeXFormat{LaTeX2e}\ProvidesClass{thesis-config}[2026/12/18 HUST XeLaTeX Times New Roman Class]
\LoadClass[oneside]{article}            % Một mặt cố định, không đổi lề chẵn lẻ

%----- LOAD PACKAGES (XeLaTeX + fontspec) -----
\RequirePackage{fontspec}
\setmainfont{Times New Roman}
\setsansfont{Times New Roman}
\setmonofont[Scale=0.88]{Consolas}

\RequirePackage{amsmath}
\RequirePackage{amssymb}
\RequirePackage{anyfontsize}
\RequirePackage{scrextend}
\RequirePackage{geometry}
\RequirePackage{graphicx}
\RequirePackage{float}
\RequirePackage{tikz}
\RequirePackage{siunitx}
\RequirePackage{indentfirst}
\RequirePackage{titlesec}
\RequirePackage{tabularx}
\RequirePackage{caption}
\RequirePackage{listings}
\RequirePackage{enumitem}
\RequirePackage{booktabs}
\RequirePackage{multirow}
\RequirePackage{algorithm}
\RequirePackage{algpseudocode}
\PassOptionsToPackage{hyphens}{url}
\RequirePackage[unicode,hidelinks]{hyperref}
\g@addto@macro\UrlBreaks{\do\/\do-\do\_}

%----- LAYOUT & TYPOGRAPHY -----
\KOMAoptions{fontsize=13pt}
\geometry{a4paper, left=3.0cm, right=2.0cm, top=2.5cm, bottom=2.5cm}

\newcommand{\thesisbreak}{\clearpage}
\newcommand{\thesispagenumbering}[1]{%
    \clearpage
    \pagenumbering{#1}%
}

\AtBeginDocument{\usetikzlibrary{calc}}

\lstset{
    basicstyle=\ttfamily\fontsize{10}{12}\selectfont,
    frame=single,
    breaklines=true,
    columns=fullflexible,
    keepspaces=true,
    extendedchars=true
}

\setlist[itemize,1]{leftmargin=2.2em, labelsep=0.5em, itemsep=2pt, topsep=2pt}
\setlist[itemize,2]{leftmargin=1.6em, labelsep=0.5em, itemsep=2pt, topsep=2pt, label=$\circ$}
\setlist[enumerate,1]{leftmargin=2.2em, labelsep=0.5em, itemsep=2pt, topsep=2pt}

%----- DEFINITIONS -----
\def\degreeyear#1{\gdef\@degreeyear{#1}}
\def\degreemonth#1{\gdef\@degreemonth{#1}}
\def\degree#1{\gdef\@degree{#1}}
\def\advisor#1{\gdef\@advisor{#1}}
\def\department#1{\gdef\@department{#1}}
\def\school#1{\gdef\@school{#1}}
\def\university#1{\gdef\@university{#1}}
\def\universitycity#1{\gdef\@universitycity{#1}}
\def\authoremail#1{\gdef\@authoremail{#1}}
\def\specialization#1{\gdef\@specialization{#1}}
\def\major#1{\gdef\@major{#1}}
\def\members#1{\gdef\@members{#1}}
\def\studentid#1{\gdef\@studentid{#1}}
\def\classcode#1{\gdef\@classcode{#1}}

%----- TRANG BÌA (THEO ĐÚNG BỐ CỤC baocao.docx) -----
\newcommand{\projectCover}{%
    \thispagestyle{empty}%
    \begin{center}
        {\fontsize{16pt}{20pt}\selectfont\textbf{\MakeUppercase{\@university}}\par}
        \vspace{0.3em}
        {\fontsize{16pt}{20pt}\selectfont\textbf{\MakeUppercase{\@school}}\par}
        \vspace{0.4em}
        {\fontsize{14pt}{18pt}\selectfont\textbf{---------------\;\raisebox{-0.25ex}{*}\;---------------}\par}
        \vspace{1.2cm}
        \includegraphics[width=2.99cm, height=4.42cm]{Images/Logo_Hust_Docx.png}\par
        \vspace{1.2cm}
        {\fontsize{22pt}{26pt}\selectfont\textbf{\MakeUppercase{\@degree}}\par}
        \vspace{0.8cm}
        {\fontsize{16pt}{22pt}\selectfont\textbf{Đề tài: \MakeUppercase{\@title}}\par}
    \end{center}
    \vspace{1.6cm}
    \noindent\hspace*{2.5cm}%
    {\fontsize{13.5pt}{20pt}\selectfont\textbf{%
    \begin{tabular}{@{}l@{\hspace{0.5cm}}l@{}}
        Giảng viên hướng dẫn: & \@advisor \\
        Sinh viên thực hiện: & \@author \\
        Mã số sinh viên: & \@studentid \\
        Lớp: & \@classcode \\
    \end{tabular}}}
    \vfill
    \begin{center}
        {\fontsize{14pt}{18pt}\selectfont\textbf{Hà Nội, năm \@degreeyear}\par}
    \end{center}
    \thesisbreak
}

%----- HEADING CHƯƠNG -----
\newcommand{\chaptercustom}[2]{%
    \setcounter{section}{\numexpr#1-1\relax}%
    \refstepcounter{section}%
    \section*{\centering CHƯƠNG #1. #2}%
    \addcontentsline{toc}{section}{\numberline{}CHƯƠNG #1. #2}%
    \setcounter{figure}{0}%
    \setcounter{table}{0}%
    \setcounter{equation}{0}%
}

%----- ĐỊNH DẠNG VĂN BẢN -----
\renewcommand{\baselinestretch}{1.25}
\setlength{\parskip}{5pt}
\setlength{\parindent}{1cm}
\setlength{\emergencystretch}{3em}
\raggedbottom

%----- PHƯƠNG TRÌNH, MỤC LỤC, BẢNG, HÌNH -----
\makeatletter
\renewcommand{\theequation}{\thesection.\arabic{equation}}
\def\tagform@#1{\maketag@@@{\textit{\fontsize{12pt}{0}\selectfont PT #1}}}
\makeatother

\renewcommand{\contentsname}{\centering MỤC LỤC}
\renewcommand{\listtablename}{\centering DANH MỤC BẢNG BIỂU}
\renewcommand{\tablename}{Bảng}
\renewcommand{\thetable}{\thesection.\arabic{table}}
\DeclareCaptionFont{size12}{\fontsize{12pt}{14pt}\selectfont}
\captionsetup[table]{labelsep=space, font={size12, it}}
\newcolumntype{s}{>{\centering\arraybackslash\hsize=.7\hsize}X}
\newcolumntype{a}{>{\centering\arraybackslash\hsize=1.3\hsize}X}

\renewcommand{\listfigurename}{\centering DANH MỤC HÌNH VẼ}
\renewcommand{\figurename}{Hình}
\renewcommand{\thefigure}{\thesection.\arabic{figure}}
\captionsetup[figure]{labelsep=space, font={size12, it}}
\floatname{algorithm}{Thuật toán}

\renewcommand{\refname}{\centering TÀI LIỆU THAM KHẢO}

%----- HEADING CẤP CON -----
\setcounter{secnumdepth}{4}
\titlespacing*{\section}{0pt}{0pt}{18pt}
\titleformat*{\section}{\fontsize{16pt}{20pt}\selectfont\bfseries}
\titlespacing*{\subsection}{0pt}{10pt}{2pt}
\titleformat*{\subsection}{\fontsize{14pt}{18pt}\selectfont\bfseries}
\titlespacing*{\subsubsection}{0pt}{8pt}{2pt}
\titleformat*{\subsubsection}{\fontsize{13pt}{17pt}\selectfont\bfseries\itshape}
\titlespacing*{\paragraph}{0pt}{8pt}{2pt}
\titleformat*{\paragraph}{\fontsize{13pt}{17pt}\selectfont\itshape}
\endinput
