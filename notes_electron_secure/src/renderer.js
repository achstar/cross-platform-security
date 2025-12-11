class NotesApp {
    constructor() {
        this.notes = [];
        this.currentNoteId = null;
        this.autoSaveTimeout = null;
        this.initializeElements();
        this.attachEventListeners();
        this.loadNotesFromElectron();
    }

    initializeElements() {
        this.notesList = document.getElementById('notesList');
        this.noteTitle = document.getElementById('noteTitle');
        this.noteContent = document.getElementById('noteContent');
        this.searchBox = document.getElementById('searchBox');
        this.newNoteBtn = document.getElementById('newNoteBtn');
        this.deleteBtn = document.getElementById('deleteBtn');
        this.exportBtn = document.getElementById('exportBtn');
        this.wordCount = document.getElementById('wordCount');
        this.lastSaved = document.getElementById('lastSaved');
    }

    attachEventListeners() {
        this.newNoteBtn.addEventListener('click', () => this.createNewNote());
        this.deleteBtn.addEventListener('click', () => this.deleteCurrentNote());
        this.exportBtn.addEventListener('click', () => this.exportCurrentNote());
        this.searchBox.addEventListener('input', (e) => this.searchNotes(e.target.value));
        this.noteTitle.addEventListener('input', () => this.scheduleAutoSave());
        this.noteContent.addEventListener('input', () => {
            this.updateWordCount();
            this.scheduleAutoSave();
        });
    }

    // ========================================
    // FILE OPERATIONS NOW USE IPC
    // ========================================

    async loadNotesFromElectron() {
        try {
            this.notes = await window.electronAPI.loadNotes();
            
            // Create default note if empty
            if (this.notes.length === 0) {
                this.notes = [{
                    id: this.generateId(),
                    title: 'Welcome to SecureNotes',
                    content: 'This is the secure Electron version!\n\nFeatures:\n- Context isolation\n- No Node.js in renderer\n- All file ops via IPC',
                    createdAt: new Date().toISOString(),
                    updatedAt: new Date().toISOString()
                }];
                await this.saveNotes();
            }
            
            this.renderNotesList();
            if (this.notes.length > 0) {
                this.selectNote(this.notes[0].id);
            }
        } catch (error) {
            console.error('Error loading notes:', error);
        }
    }

    async saveNotes() {
        try {
            // use IPC to call main process
            const result = await window.electronAPI.saveNotes(this.notes);
            if (result.success) {
                this.lastSaved.textContent = `Saved at ${new Date().toLocaleTimeString()}`;
                return true;
            } else {
                this.lastSaved.textContent = 'Error saving';
                return false;
            }
        } catch (e) {
            console.error('Error saving notes:', e);
            this.lastSaved.textContent = 'Error saving';
            return false;
        }
    }

    async exportCurrentNote() {
        if (!this.currentNoteId) return;

        const note = this.notes.find(n => n.id === this.currentNoteId);
        if (!note) return;

        const result = await window.electronAPI.exportNote(note);
        if (result.success && !result.canceled) {
            alert(`Note exported to: ${result.filePath}`);
        }
    }

    generateId() {
        return 'note_' + Date.now() + '_' + Math.random().toString(36).substr(2, 9);
    }

    createNewNote() {
        const newNote = {
            id: this.generateId(),
            title: 'Untitled Note',
            content: '',
            createdAt: new Date().toISOString(),
            updatedAt: new Date().toISOString()
        };
        
        this.notes.unshift(newNote);
        this.saveNotes();
        this.renderNotesList();
        this.selectNote(newNote.id);
    }

    selectNote(noteId) {
        const note = this.notes.find(n => n.id === noteId);
        if (!note) return;

        this.currentNoteId = noteId;
        this.noteTitle.value = note.title;
        this.noteContent.value = note.content;
        this.updateWordCount();
        this.renderNotesList();
    }

    scheduleAutoSave() {
        if (this.autoSaveTimeout) {
            clearTimeout(this.autoSaveTimeout);
        }
        
        this.lastSaved.textContent = 'Saving...';
        
        this.autoSaveTimeout = setTimeout(() => {
            this.saveCurrentNote();
        }, 1000);
    }

    saveCurrentNote() {
        if (!this.currentNoteId) return;

        const note = this.notes.find(n => n.id === this.currentNoteId);
        if (!note) return;

        note.title = this.noteTitle.value || 'Untitled Note';
        note.content = this.noteContent.value;
        note.updatedAt = new Date().toISOString();

        this.saveNotes();
        this.renderNotesList();
    }

    deleteCurrentNote() {
        if (!this.currentNoteId) return;

        if (!confirm('Are you sure you want to delete this note?')) {
            return;
        }

        this.notes = this.notes.filter(n => n.id !== this.currentNoteId);
        this.saveNotes();
        this.renderNotesList();

        if (this.notes.length > 0) {
            this.selectNote(this.notes[0].id);
        } else {
            this.currentNoteId = null;
            this.noteTitle.value = '';
            this.noteContent.value = '';
            this.updateWordCount();
        }
    }

    searchNotes(query) {
        this.renderNotesList(query.toLowerCase());
    }

    renderNotesList(searchQuery = '') {
        const filteredNotes = searchQuery 
            ? this.notes.filter(note => 
                note.title.toLowerCase().includes(searchQuery) || 
                note.content.toLowerCase().includes(searchQuery)
              )
            : this.notes;

        if (filteredNotes.length === 0) {
            this.notesList.innerHTML = '<div style="padding: 20px; text-align: center; color: #999;">No notes found</div>';
            return;
        }

        this.notesList.innerHTML = filteredNotes.map(note => {
            const preview = note.content.substring(0, 50).replace(/\n/g, ' ');
            const isActive = note.id === this.currentNoteId;
            
            return `
                <div class="note-item ${isActive ? 'active' : ''}" data-note-id="${note.id}">
                    <div class="note-item-title">${this.escapeHtml(note.title)}</div>
                    <div class="note-item-preview">${this.escapeHtml(preview)}${note.content.length > 50 ? '...' : ''}</div>
                    <div class="note-item-date">${new Date(note.updatedAt).toLocaleDateString()}</div>
                </div>
            `;
        }).join('');

        this.notesList.querySelectorAll('.note-item').forEach(item => {
            item.addEventListener('click', () => {
                this.selectNote(item.dataset.noteId);
            });
        });
    }

    updateWordCount() {
        const text = this.noteContent.value.trim();
        const words = text ? text.split(/\s+/).length : 0;
        this.wordCount.textContent = `${words} word${words !== 1 ? 's' : ''}`;
    }

    sanitizeFilename(filename) {
        return filename.replace(/[^a-z0-9]/gi, '_').toLowerCase();
    }

    escapeHtml(text) {
        const div = document.createElement('div');
        div.textContent = text;
        return div.innerHTML;
    }
}

// Initialize the app
document.addEventListener('DOMContentLoaded', () => {
    window.app = new NotesApp();
});